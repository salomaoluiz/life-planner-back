import { Inject, Injectable } from '@nestjs/common';

import { GoalMapper } from '@finance/data/datasource/mapper/GoalMapper';
import {
  GoalSourceInput,
  IFinanceGoalDatasource,
} from '@finance/data/repository/datasource/IFinanceGoalDatasource';
import GoalEntity from '@finance/domain/entity/GoalEntity';
import GoalMonthEntity from '@finance/domain/entity/GoalMonthEntity';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import {
  CreateGoalRepositoryParams,
  FreezeGoalMonthRepositoryParams,
  GoalSourceWrite,
  GoalStatusFilter,
  IFinanceGoalRepository,
  UpdateGoalRepositoryParams,
  UpsertGoalMonthRepositoryParams,
} from '@finance/domain/repository';

function toDate(month: string): Date {
  return new Date(`${month.length === 7 ? `${month}-01` : month}T00:00:00.000Z`);
}
function toSources(sources: GoalSourceWrite[]): GoalSourceInput[] {
  return sources.map((source, position) => ({
    account_id: source.accountId,
    asset_id: source.assetId,
    baseline:
      source.baseline === undefined || source.baseline === null ? null : BigInt(source.baseline),
    baseline_at: source.baselineAt ?? null,
    cap: source.cap === undefined || source.cap === null ? null : BigInt(source.cap),
    id: source.id,
    kind: source.kind,
    mode: source.mode,
    position,
  }));
}

@Injectable()
export class FinanceGoalRepository implements IFinanceGoalRepository {
  constructor(
    @Inject('IFinanceGoalDatasource')
    private readonly datasource: IFinanceGoalDatasource,
  ) {}

  async countGoalsByOwner(access: Pick<OwnerAccess, 'owner' | 'ownerId'>): Promise<number> {
    return this.datasource.count(access.owner, access.ownerId);
  }

  async createGoal(params: CreateGoalRepositoryParams): Promise<GoalEntity> {
    const row = await this.datasource.create({
      color: params.color,
      created_by: params.createdBy,
      deadline_month: toDate(params.deadlineMonth),
      icon: params.icon,
      item_day: params.itemDay,
      name: params.name,
      notes: params.notes,
      origin_account_id: params.originAccountId,
      owner: params.owner,
      owner_id: params.ownerId,
      sources: toSources(params.sources),
      target: BigInt(params.target),
    });

    return GoalMapper.toDomain(row);
  }

  async deleteGoal(id: string): Promise<void> {
    await this.datasource.deleteById(id);
  }

  async deleteGoalsByOwner(access: Pick<OwnerAccess, 'owner' | 'ownerId'>): Promise<number> {
    return this.datasource.deleteByOwner(access.owner, access.ownerId);
  }

  async findActiveGoals(): Promise<GoalEntity[]> {
    const rows = await this.datasource.findActive();

    return rows.map((row) => GoalMapper.toDomain(row));
  }

  async findGoalById(id: string): Promise<GoalEntity | undefined> {
    const row = await this.datasource.findById(id);

    return row ? GoalMapper.toDomain(row) : undefined;
  }

  async findGoalMonths(goalIds: string[], fromMonth: string): Promise<GoalMonthEntity[]> {
    const rows = await this.datasource.findMonths(goalIds, toDate(fromMonth));

    return rows.map((row) => GoalMapper.monthToDomain(row));
  }

  async findGoalsByIds(ids: string[]): Promise<GoalEntity[]> {
    const rows = await this.datasource.findByIds(ids);

    return rows.map((row) => GoalMapper.toDomain(row));
  }

  async findGoalsByOwners(owners: OwnerAccess[], status?: GoalStatusFilter): Promise<GoalEntity[]> {
    const rows = await this.datasource.findByOwners(
      owners.map((access) => ({ owner: access.owner, owner_id: access.ownerId })),
      status === undefined ? undefined : status === 'ARCHIVED',
    );

    return rows.map((row) => GoalMapper.toDomain(row));
  }

  async findUnfrozenGoalMonths(
    beforeMonth: string,
    goalIds?: string[],
  ): Promise<GoalMonthEntity[]> {
    const rows = await this.datasource.findUnfrozenMonths(toDate(beforeMonth), goalIds);

    return rows.map((row) => GoalMapper.monthToDomain(row));
  }

  async freezeGoalMonth(params: FreezeGoalMonthRepositoryParams): Promise<void> {
    await this.datasource.freezeMonth(params.goalId, toDate(params.month), BigInt(params.cameIn));
  }

  async setGoalMonthSkipped(goalId: string, month: string, skipped: boolean): Promise<void> {
    await this.datasource.setSkipped(goalId, toDate(month), skipped);
  }

  async updateGoal(id: string, params: UpdateGoalRepositoryParams): Promise<GoalEntity> {
    const row = await this.datasource.update(id, {
      archived_at: params.archivedAt,
      color: params.color,
      deadline_month: params.deadlineMonth === undefined ? undefined : toDate(params.deadlineMonth),
      icon: params.icon,
      item_day: params.itemDay,
      name: params.name,
      notes: params.notes,
      origin_account_id: params.originAccountId,
      sources: params.sources === undefined ? undefined : toSources(params.sources),
      target: params.target === undefined ? undefined : BigInt(params.target),
    });

    return GoalMapper.toDomain(row);
  }

  async upsertGoalMonth(params: UpsertGoalMonthRepositoryParams): Promise<void> {
    await this.datasource.upsertMonth({
      goal_id: params.goalId,
      month: toDate(params.month),
      needed: BigInt(params.needed),
      saved_at_start: BigInt(params.savedAtStart),
    });
  }
}
