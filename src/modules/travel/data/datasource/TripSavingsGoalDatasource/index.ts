import { Injectable } from '@nestjs/common';

import { OwnerType, Prisma } from '@db/client';
import { Database } from '@shared/infra/db/Database';
import {
  ITripSavingsGoalDatasource,
  TRIP_SAVINGS_GOAL_INCLUDE,
  TripSavingsGoalRow,
} from '@travel/data/repository/datasource/ITripSavingsGoalDatasource';
import { TripSavingsGoalInput } from '@travel/domain/entity/TripSavingsGoalEntity';
import { TripSavingsSourceKind } from '@travel/domain/enum';

function toDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

@Injectable()
export class TripSavingsGoalDatasource implements ITripSavingsGoalDatasource {
  constructor(private readonly db: Database) {}

  async clearTransfer(tripId: string): Promise<boolean> {
    const { count } = await this.db.client.tripSavingsGoal.updateMany({
      data: { transfer_recurrence_id: null },
      where: { trip_id: tripId },
    });

    return count > 0;
  }

  async delete(tripId: string): Promise<boolean> {
    const { count } = await this.db.client.tripSavingsGoal.deleteMany({
      where: { trip_id: tripId },
    });

    return count > 0;
  }

  async findByOwners(
    owners: { owner: OwnerType; owner_id: string }[],
    today: Date,
  ): Promise<TripSavingsGoalRow[]> {
    if (owners.length === 0) {
      return [];
    }

    return this.db.client.tripSavingsGoal.findMany({
      include: TRIP_SAVINGS_GOAL_INCLUDE,
      orderBy: { deadline: 'asc' },
      where: {
        trip: {
          OR: owners.map((row) => ({ owner: row.owner, owner_id: row.owner_id })),
          start_date: { gt: today },
          status: { notIn: ['CANCELLED', 'IDEA'] },
        },
      },
    });
  }

  async findByTripId(tripId: string): Promise<null | TripSavingsGoalRow> {
    return this.db.client.tripSavingsGoal.findUnique({
      include: TRIP_SAVINGS_GOAL_INCLUDE,
      where: { trip_id: tripId },
    });
  }

  async findByTripIds(tripIds: string[]): Promise<TripSavingsGoalRow[]> {
    if (tripIds.length === 0) {
      return [];
    }

    return this.db.client.tripSavingsGoal.findMany({
      include: TRIP_SAVINGS_GOAL_INCLUDE,
      where: { trip_id: { in: tripIds } },
    });
  }

  // Spec 161 section 4: the sources whose owner is not the target family go; the link goes when its series is not the
  // family's (the personal series of the user).
  async previewMove(
    tripId: string,
    familyId: string,
  ): Promise<{ sourcesRemoved: number; transferUnlinked: boolean }> {
    const goal = await this.db.client.tripSavingsGoal.findUnique({
      include: {
        recurrence: { select: { owner: true, owner_id: true } },
        sources: {
          include: {
            account: { select: { owner: true, owner_id: true } },
            asset: { select: { owner: true, owner_id: true } },
          },
        },
      },
      where: { trip_id: tripId },
    });

    if (!goal) {
      return { sourcesRemoved: 0, transferUnlinked: false };
    }

    function foreign(owner?: { owner: string; owner_id: string } | null): boolean {
      return !owner || owner.owner !== 'FAMILY' || owner.owner_id !== familyId;
    }

    return {
      sourcesRemoved: goal.sources.filter((source) => foreign(source.account ?? source.asset))
        .length,
      transferUnlinked: goal.recurrence ? foreign(goal.recurrence) : false,
    };
  }

  async save(
    tripId: string,
    input: TripSavingsGoalInput,
    createdBy: string,
  ): Promise<{ created: boolean; row: TripSavingsGoalRow; transferUnlinked: boolean }> {
    return this.db.client.$transaction(async (tx) => {
      const existing = await tx.tripSavingsGoal.findUnique({
        include: { recurrence: { select: { to_account_id: true } }, sources: true },
        where: { trip_id: tripId },
      });
      const fields = {
        deadline: toDate(input.deadline),
        follow_budget: input.followBudget,
        target_amount: input.followBudget ? null : input.targetAmount,
      };
      const goal = existing
        ? await tx.tripSavingsGoal.update({ data: fields, where: { id: existing.id } })
        : await tx.tripSavingsGoal.create({
            data: { ...fields, created_by: createdBy, trip_id: tripId },
          });

      await this.replaceSources(tx, goal.id, existing?.sources ?? [], input);

      const destination = existing?.recurrence?.to_account_id ?? null;
      const keepsDestination =
        destination !== null &&
        input.sources.some(
          (source) =>
            source.kind === TripSavingsSourceKind.ACCOUNT && source.accountId === destination,
        );
      const transferUnlinked = existing?.transfer_recurrence_id != null && !keepsDestination;

      if (transferUnlinked) {
        await tx.tripSavingsGoal.update({
          data: { transfer_recurrence_id: null },
          where: { id: goal.id },
        });
      }

      return {
        created: existing === null,
        row: await tx.tripSavingsGoal.findUniqueOrThrow({
          include: TRIP_SAVINGS_GOAL_INCLUDE,
          where: { id: goal.id },
        }),
        transferUnlinked,
      };
    });
  }

  async setTransfer(tripId: string, recurrenceId: string): Promise<boolean> {
    const { count } = await this.db.client.tripSavingsGoal.updateMany({
      data: { transfer_recurrence_id: recurrenceId },
      where: { trip_id: tripId },
    });

    return count > 0;
  }

  // The sources replace the list in the order sent; the id of an unchanged account or asset is kept.
  private async replaceSources(
    tx: Prisma.TransactionClient,
    goalId: string,
    existing: { account_id: null | string; asset_id: null | string; id: string }[],
    input: TripSavingsGoalInput,
  ): Promise<void> {
    function keyOf(accountId: null | string | undefined, assetId: null | string | undefined) {
      return accountId ? `A:${accountId}` : `S:${assetId}`;
    }
    const kept = new Map(existing.map((row) => [keyOf(row.account_id, row.asset_id), row.id]));
    const wanted = new Set(input.sources.map((source) => keyOf(source.accountId, source.assetId)));
    const removed = existing.filter((row) => !wanted.has(keyOf(row.account_id, row.asset_id)));

    if (removed.length > 0) {
      await tx.tripSavingsGoalSource.deleteMany({
        where: { id: { in: removed.map((row) => row.id) } },
      });
    }

    for (const [position, source] of input.sources.entries()) {
      const id = kept.get(keyOf(source.accountId, source.assetId));
      const data = {
        account_id: source.accountId ?? null,
        asset_id: source.assetId ?? null,
        cap_amount: source.capAmount,
        goal_id: goalId,
        kind: source.kind,
        position,
      };

      if (id) {
        await tx.tripSavingsGoalSource.update({ data, where: { id } });
      } else {
        await tx.tripSavingsGoalSource.create({ data });
      }
    }
  }
}
