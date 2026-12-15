import { Injectable } from '@nestjs/common';

import { Prisma } from '@db/client';
import { Database } from '@shared/infra/db/Database';
import { uuidV4 } from '@shared/infra/uuid';
import {
  GuestExpenseData,
  GuestExpenseRow,
  ITripSplitDatasource,
  SHARE_INCLUDE,
  ShareRow,
  ShareTargetData,
  ShareWriteData,
  SplitGroupRow,
  SplitSettingsRow,
  TravelerUsageRow,
} from '@travel/data/repository/datasource/ITripSplitDatasource';
import { TripShareTargetKind } from '@travel/domain/enum';

const MAX_WEIGHT = 99.9;
const MIN_WEIGHT = 0.1;

type Client = Prisma.TransactionClient;

// The column of the share table that holds the target of each kind.
function targetColumn(kind: TripShareTargetKind) {
  switch (kind) {
    case TripShareTargetKind.GUEST_EXPENSE:
      return 'guest_expense_id';
    case TripShareTargetKind.INSTALLMENT_PLAN:
      return 'installment_plan_id';
    case TripShareTargetKind.RECURRENCE:
      return 'recurrence_id';
    case TripShareTargetKind.SPLIT:
      return 'split_id';
    default:
      return 'transaction_id';
  }
}
function whereTargets(
  tripId: string,
  targets: ShareTargetData[],
): Prisma.TripExpenseShareWhereInput {
  return {
    OR: targets.map((target) => ({ [targetColumn(target.kind)]: target.id })),
    trip_id: tripId,
  };
}
// FR 27: the remaining amounts become proportional weights (0.1 to 99.9).
function amountsToWeights(amounts: number[]): number[] {
  const biggest = Math.max(...amounts, 1);

  return amounts.map((amount) =>
    Math.min(MAX_WEIGHT, Math.max(MIN_WEIGHT, Math.round((amount / biggest) * 10 * 1000) / 1000)),
  );
}

@Injectable()
export class TripSplitDatasource implements ITripSplitDatasource {
  constructor(private readonly db: Database) {}

  async countGuestExpenses(tripId: string): Promise<number> {
    return this.db.client.tripGuestExpense.count({ where: { trip_id: tripId } });
  }

  async createGuestExpense(
    tripId: string,
    data: GuestExpenseData,
    share: ShareWriteData,
    userId: string,
  ): Promise<GuestExpenseRow> {
    return this.db.client.$transaction(async (tx) => {
      const row = await tx.tripGuestExpense.create({
        data: { ...data, created_by: userId, trip_id: tripId, updated_by: userId },
      });

      await this.insertShares(
        tx,
        tripId,
        [{ ...share, target: { id: row.id, kind: TripShareTargetKind.GUEST_EXPENSE } }],
        userId,
      );

      return row;
    });
  }

  async deleteGuestExpense(id: string): Promise<boolean> {
    const { count } = await this.db.client.tripGuestExpense.deleteMany({ where: { id } });

    return count > 0;
  }

  async findGroups(tripId: string): Promise<SplitGroupRow[]> {
    return this.db.client.tripSplitGroup.findMany({
      include: { travelers: { select: { id: true } } },
      orderBy: { position: 'asc' },
      where: { trip_id: tripId },
    });
  }

  async findGuestExpense(id: string): Promise<GuestExpenseRow | null> {
    return this.db.client.tripGuestExpense.findUnique({ where: { id } });
  }

  async findSettings(tripId: string): Promise<null | SplitSettingsRow> {
    return this.db.client.tripSplitSettings.findUnique({ where: { trip_id: tripId } });
  }

  async findShares(tripId: string): Promise<ShareRow[]> {
    return this.db.client.tripExpenseShare.findMany({
      include: SHARE_INCLUDE,
      where: { trip_id: tripId },
    });
  }

  async findUsage(tripId: string, travelerIds: string[]): Promise<TravelerUsageRow[]> {
    if (travelerIds.length === 0) {
      return [];
    }

    const [shared, paid] = await Promise.all([
      this.db.client.tripExpenseSharePerson.groupBy({
        _count: { _all: true },
        by: ['traveler_id'],
        where: { share: { trip_id: tripId }, traveler_id: { in: travelerIds } },
      }),
      this.db.client.tripGuestExpense.groupBy({
        _count: { _all: true },
        by: ['paid_by_traveler_id'],
        where: { paid_by_traveler_id: { in: travelerIds }, trip_id: tripId },
      }),
    ]);

    return travelerIds.map((travelerId) => ({
      paidCount: paid.find((row) => row.paid_by_traveler_id === travelerId)?._count._all ?? 0,
      shareCount: shared.find((row) => row.traveler_id === travelerId)?._count._all ?? 0,
      travelerId,
    }));
  }

  async listGuestExpenses(tripId: string): Promise<GuestExpenseRow[]> {
    return this.db.client.tripGuestExpense.findMany({
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
      where: { trip_id: tripId },
    });
  }

  // Finance shares are kept only while the target is still linked to the trip (the caller passes the valid ones).
  async pruneShares(tripId: string, validTargets: ShareTargetData[]): Promise<number> {
    const { count } = await this.db.client.tripExpenseShare.deleteMany({
      where: {
        NOT: { target_kind: TripShareTargetKind.GUEST_EXPENSE },
        trip_id: tripId,
        ...(validTargets.length > 0
          ? {
              NOT: [
                { target_kind: TripShareTargetKind.GUEST_EXPENSE },
                whereTargets(tripId, validTargets),
              ],
            }
          : {}),
      },
    });

    return count;
  }

  async redistribute(
    tripId: string,
    travelerIds: string[],
  ): Promise<{ deletedGuestExpenses: number; unsharedTargets: number }> {
    return this.db.client.$transaction(async (tx) => {
      const { count: deletedGuestExpenses } = await tx.tripGuestExpense.deleteMany({
        where: { paid_by_traveler_id: { in: travelerIds }, trip_id: tripId },
      });
      const shares = await tx.tripExpenseShare.findMany({
        include: SHARE_INCLUDE,
        where: { people: { some: { traveler_id: { in: travelerIds } } }, trip_id: tripId },
      });
      let unsharedTargets = 0;

      for (const share of shares) {
        const left = share.people.filter((person) => !travelerIds.includes(person.traveler_id));

        if (left.length === 0) {
          await tx.tripExpenseShare.delete({ where: { id: share.id } });
          unsharedTargets += 1;
          continue;
        }

        await tx.tripExpenseSharePerson.deleteMany({
          where: { share_id: share.id, traveler_id: { in: travelerIds } },
        });

        if (share.mode === 'AMOUNTS') {
          const weights = amountsToWeights(left.map((person) => Number(person.amount ?? 0)));

          for (const [index, person] of left.entries()) {
            await tx.tripExpenseSharePerson.update({
              data: { amount: null, weight: weights[index] },
              where: {
                share_id_traveler_id: { share_id: share.id, traveler_id: person.traveler_id },
              },
            });
          }

          await tx.tripExpenseShare.update({ data: { mode: 'WEIGHTS' }, where: { id: share.id } });
        }
      }

      return { deletedGuestExpenses, unsharedTargets };
    });
  }

  async replaceGroups(
    tripId: string,
    groups: { id?: string; name: string; travelerIds: string[] }[],
  ): Promise<void> {
    await this.db.client.$transaction(async (tx) => {
      const keep = groups.flatMap((group) => group.id ?? []);

      await tx.tripSplitGroup.deleteMany({ where: { id: { notIn: keep }, trip_id: tripId } });
      await tx.tripTraveler.updateMany({
        data: { split_group_id: null },
        where: { split_group_id: { not: null }, trip_id: tripId },
      });

      for (const [position, group] of groups.entries()) {
        const row = group.id
          ? await tx.tripSplitGroup.update({
              data: { name: group.name, position },
              where: { id: group.id },
            })
          : await tx.tripSplitGroup.create({
              data: { name: group.name, position, trip_id: tripId },
            });

        await tx.tripTraveler.updateMany({
          data: { split_group_id: row.id },
          where: { id: { in: group.travelerIds }, trip_id: tripId },
        });
      }
    });
  }

  async saveSettings(
    tripId: string,
    enabled: boolean,
    defaultRule: 'EQUAL_ALL' | 'NONE',
    userId: string,
  ): Promise<void> {
    await this.db.client.tripSplitSettings.upsert({
      create: { default_rule: defaultRule, enabled, trip_id: tripId, updated_by: userId },
      update: { default_rule: defaultRule, enabled, updated_by: userId },
      where: { trip_id: tripId },
    });
  }

  async updateGuestExpense(
    id: string,
    data: GuestExpenseData,
    share: null | ShareWriteData,
    userId: string,
  ): Promise<GuestExpenseRow> {
    return this.db.client.$transaction(async (tx) => {
      const row = await tx.tripGuestExpense.update({
        data: { ...data, updated_by: userId },
        where: { id },
      });

      if (share) {
        await tx.tripExpenseShare.deleteMany({ where: { guest_expense_id: id } });
        await this.insertShares(
          tx,
          row.trip_id,
          [{ ...share, target: { id, kind: TripShareTargetKind.GUEST_EXPENSE } }],
          userId,
        );
      }

      return row;
    });
  }

  // Replaces the shares of the upserted targets (the people included) and removes the deleted ones, in one transaction.
  private async insertShares(
    tx: Client,
    tripId: string,
    shares: ShareWriteData[],
    userId: null | string,
  ): Promise<string[]> {
    if (shares.length === 0) {
      return [];
    }

    const rows = shares.map((share) => ({ id: uuidV4(), share }));

    await tx.tripExpenseShare.createMany({
      data: rows.map(({ id, share }) => ({
        id,
        mode: share.mode,
        state: share.state,
        target_kind: share.target.kind,
        [targetColumn(share.target.kind)]: share.target.id,
        trip_id: tripId,
        updated_by: userId,
      })),
    });
    await tx.tripExpenseSharePerson.createMany({
      data: rows.flatMap(({ id, share }) =>
        share.people.map((person) => ({
          amount: person.amount,
          share_id: id,
          traveler_id: person.travelerId,
          weight: person.weight,
        })),
      ),
    });

    return rows.map((row) => row.id);
  }

  async writeShares(
    tripId: string,
    changes: { deletes: ShareTargetData[]; upserts: ShareWriteData[] },
    userId: null | string,
  ): Promise<ShareRow[]> {
    return this.db.client.$transaction(async (tx) => {
      const removing = [...changes.deletes, ...changes.upserts.map((share) => share.target)];

      if (removing.length > 0) {
        await tx.tripExpenseShare.deleteMany({ where: whereTargets(tripId, removing) });
      }

      const ids = await this.insertShares(tx, tripId, changes.upserts, userId);

      return ids.length === 0
        ? []
        : tx.tripExpenseShare.findMany({ include: SHARE_INCLUDE, where: { id: { in: ids } } });
    });
  }
}
