import { Injectable } from '@nestjs/common';

import { OwnerType, Prisma } from '@db/client';
import {
  CreateGoalDatasourceParams,
  GoalMonthRow,
  GoalOwnerRow,
  GoalRow,
  GoalSourceInput,
  IFinanceGoalDatasource,
  UpdateGoalDatasourceParams,
} from '@finance/data/repository/datasource/IFinanceGoalDatasource';
import { Database } from '@shared/infra/db/Database';

const WITH_SOURCES = { sources: { orderBy: { position: 'asc' } } } as const;

function toCreate(source: GoalSourceInput): Prisma.FinanceGoalSourceCreateWithoutGoalInput {
  const { account_id: accountId, asset_id: assetId, id, ...rest } = source;

  void id;

  return {
    ...rest,
    ...(accountId ? { account: { connect: { id: accountId } } } : {}),
    ...(assetId ? { asset: { connect: { id: assetId } } } : {}),
  };
}

// Spec 168: goals and their sources are written as a whole by one nested statement group, so a source that stays keeps
// its id (and the links to it) and the others are removed or created.
function originOf(originId: null | string | undefined) {
  if (originId === undefined) {
    return {};
  }

  return originId === null
    ? { origin_account: { disconnect: true } }
    : { origin_account: { connect: { id: originId } } };
}

@Injectable()
export class FinanceGoalDatasource implements IFinanceGoalDatasource {
  constructor(private readonly db: Database) {}

  async count(owner: OwnerType, ownerId: string): Promise<number> {
    return this.db.client.financeGoal.count({ where: { owner, owner_id: ownerId } });
  }

  async create(params: CreateGoalDatasourceParams): Promise<GoalRow> {
    const { origin_account_id: originId, sources, ...rest } = params;

    return this.db.client.financeGoal.create({
      data: {
        ...rest,
        ...(originId ? { origin_account: { connect: { id: originId } } } : {}),
        sources: { create: sources.map(toCreate) },
      },
      include: WITH_SOURCES,
    });
  }

  async deleteById(id: string): Promise<void> {
    await this.db.client.financeGoal.deleteMany({ where: { id } });
  }

  async deleteByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    const result = await this.db.client.financeGoal.deleteMany({
      where: { owner, owner_id: ownerId },
    });

    return result.count;
  }

  async findActive(): Promise<GoalRow[]> {
    return this.db.client.financeGoal.findMany({
      include: WITH_SOURCES,
      orderBy: { id: 'asc' },
      where: { archived_at: null },
    });
  }

  async findById(id: string): Promise<GoalRow | null> {
    return this.db.client.financeGoal.findUnique({ include: WITH_SOURCES, where: { id } });
  }

  async findByIds(ids: string[]): Promise<GoalRow[]> {
    if (ids.length === 0) {
      return [];
    }

    return this.db.client.financeGoal.findMany({
      include: WITH_SOURCES,
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
      where: { id: { in: ids } },
    });
  }

  async findByOwners(owners: GoalOwnerRow[], archived?: boolean): Promise<GoalRow[]> {
    if (owners.length === 0) {
      return [];
    }

    return this.db.client.financeGoal.findMany({
      include: WITH_SOURCES,
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
      where: {
        OR: owners.map((row) => ({ owner: row.owner, owner_id: row.owner_id })),
        ...(archived === undefined ? {} : { archived_at: archived ? { not: null } : null }),
      },
    });
  }

  async findMonths(goalIds: string[], from: Date): Promise<GoalMonthRow[]> {
    if (goalIds.length === 0) {
      return [];
    }

    return this.db.client.financeGoalMonth.findMany({
      orderBy: [{ month: 'asc' }, { goal_id: 'asc' }],
      where: { goal_id: { in: goalIds }, month: { gte: from } },
    });
  }

  async findUnfrozenMonths(before: Date, goalIds?: string[]): Promise<GoalMonthRow[]> {
    if (goalIds && goalIds.length === 0) {
      return [];
    }

    return this.db.client.financeGoalMonth.findMany({
      orderBy: [{ month: 'asc' }, { goal_id: 'asc' }],
      where: {
        came_in: null,
        ...(goalIds ? { goal_id: { in: goalIds } } : {}),
        month: { lt: before },
      },
    });
  }

  async freezeMonth(goalId: string, month: Date, cameIn: bigint): Promise<void> {
    // Written once: a frozen month keeps the number it was frozen with.
    await this.db.client.financeGoalMonth.updateMany({
      data: { came_in: cameIn },
      where: { came_in: null, goal_id: goalId, month },
    });
  }

  async setSkipped(goalId: string, month: Date, skipped: boolean): Promise<void> {
    await this.db.client.financeGoalMonth.updateMany({
      data: { skipped },
      where: { goal_id: goalId, month },
    });
  }

  async update(id: string, params: UpdateGoalDatasourceParams): Promise<GoalRow> {
    const { origin_account_id: originId, sources, ...rest } = params;
    const kept = (sources ?? []).flatMap((source) => (source.id ? [source] : []));
    const added = (sources ?? []).filter((source) => !source.id);

    return this.db.client.financeGoal.update({
      data: {
        ...rest,
        ...originOf(originId),
        ...(sources === undefined
          ? {}
          : {
              sources: {
                create: added.map(toCreate),
                deleteMany: { id: { notIn: kept.map((source) => source.id as string) } },
                update: kept.map((source) => {
                  const {
                    account_id: accountId,
                    asset_id: assetId,
                    id: sourceId,
                    ...data
                  } = source;

                  void accountId;
                  void assetId;

                  return { data, where: { id: sourceId as string } };
                }),
              },
            }),
      },
      include: WITH_SOURCES,
      where: { id },
    });
  }

  async upsertMonth(params: {
    goal_id: string;
    month: Date;
    needed: bigint;
    saved_at_start: bigint;
  }): Promise<void> {
    await this.db.client.financeGoalMonth.upsert({
      create: params,
      update: { needed: params.needed, saved_at_start: params.saved_at_start },
      where: { goal_id_month: { goal_id: params.goal_id, month: params.month } },
    });
  }
}
