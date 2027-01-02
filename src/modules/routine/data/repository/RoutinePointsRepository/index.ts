import { Inject, Injectable } from '@nestjs/common';

import {
  toRedemptionEntity,
  toRewardEntity,
  toSettingsEntity,
} from '@routine/data/datasource/mapper/RoutinePointsMapper';
import { IRoutinePointsDatasource } from '@routine/data/repository/datasource/IRoutinePointsDatasource';
import { RoutinePointsSettingsEntity } from '@routine/domain/entity/RoutinePointsSettingsEntity';
import { RoutineRedemptionStatus } from '@routine/domain/enum';
import {
  HomePointsRow,
  IRoutinePointsRepository,
  LedgerItemData,
  LedgerPage,
  LedgerQuery,
  PointsOverviewData,
  PointsTotals,
  PointsTx,
} from '@routine/domain/repository';
import { monthBounds } from '@routine/domain/service/LocalDay';

function day(date: Date): string {
  return date.toISOString().slice(0, 10);
}
// `date|kind|id`: the ledger cursor (the day, the kind of the last line and its id).
function kindRank(item: LedgerItemData): number {
  return item.kind === 'EARNED' ? 0 : 1;
}
function parseCursor(
  cursor: string | undefined,
): { date: string; id: string; kind: string } | undefined {
  if (cursor === undefined) {
    return undefined;
  }

  const [date, kind, ...id] = cursor.split('|');

  return date && kind && id.length > 0 ? { date, id: id.join('|'), kind } : undefined;
}
// The merged order of the ledger: newest day first, EARNED before REDEMPTION on a day, higher id first.
function compareLines(a: LedgerItemData, b: LedgerItemData): number {
  return b.date.localeCompare(a.date) || kindRank(a) - kindRank(b) || b.id.localeCompare(a.id);
}

@Injectable()
export class RoutinePointsRepository implements IRoutinePointsRepository {
  constructor(
    @Inject('IRoutinePointsDatasource') private readonly datasource: IRoutinePointsDatasource,
  ) {}

  async cancelOpenByMember(familyId: string, userId: string, at: Date): Promise<number> {
    return this.datasource.cancelOpenByMember(familyId, userId, at);
  }

  async deleteByFamily(familyId: string): Promise<void> {
    await this.datasource.deleteByFamily(familyId);
  }

  async deleteOpenByUser(userId: string): Promise<number> {
    return this.datasource.deleteOpenByUser(userId);
  }

  async findRedemption(id: string) {
    const row = await this.datasource.findRedemption(id);

    return row ? toRedemptionEntity(row) : null;
  }

  async findReward(id: string) {
    const row = await this.datasource.findReward(id);

    return row ? toRewardEntity(row) : null;
  }

  async findSettingsByFamilies(familyIds: string[]): Promise<RoutinePointsSettingsEntity[]> {
    return (await this.datasource.findSettingsByFamilies(familyIds)).map(toSettingsEntity);
  }

  async readHomePoints(input: {
    familyIds: string[];
    month: string;
    userId: string;
  }): Promise<HomePointsRow[]> {
    const rows = await this.datasource.readHomePoints(input);

    return rows.map((row) => ({
      earned: row.earned,
      familyId: row.family_id,
      goalPoints: row.goal_points,
      goalReachedMonth: row.goal_reached_month,
      goalReward: row.goal_reward,
      toAnswer: row.to_answer,
    }));
  }

  // The settings first; when on, ONE marks statement (per member and per month), ONE sums statement, the rewards and the open requests.
  async readOverview(input: {
    familyId: string;
    month: string;
    months: string[];
  }): Promise<PointsOverviewData> {
    const settings = await this.datasource.findSettingsByFamilies([input.familyId]);

    // Points off (or never turned on): nothing else is read (the overview answers only the switch state).
    if (!settings[0]?.enabled) {
      return {
        monthTotals: [],
        requests: [],
        rewards: [],
        settings: settings[0] ? toSettingsEntity(settings[0]) : null,
        totals: new Map(),
      };
    }

    const [marks, sums, rewards, requests] = await Promise.all([
      this.datasource.readMarksTotals(input),
      this.datasource.readRedemptionSums(input.familyId),
      this.datasource.readRewards(input.familyId),
      this.datasource.readOpenRequests(input.familyId),
    ]);
    const totals = new Map<string, PointsTotals>();
    const monthTotals: { earned: number; month: string }[] = [];

    function totalsOf(userId: string): PointsTotals {
      const found = totals.get(userId) ?? { earned: 0, earnedThisMonth: 0, reserved: 0, spent: 0 };

      totals.set(userId, found);

      return found;
    }

    for (const row of marks) {
      if (row.month !== null) {
        monthTotals.push({ earned: row.points, month: row.month });
      } else if (row.user_id !== null) {
        const found = totalsOf(row.user_id);

        found.earned = row.points;
        found.earnedThisMonth = row.this_month ?? 0;
      }
    }

    for (const row of sums) {
      if (row.requested_by_id === null) {
        continue;
      }

      const found = totalsOf(row.requested_by_id);

      if (row.status === RoutineRedemptionStatus.CONFIRMED) {
        found.spent = row.points;
      } else {
        found.reserved = row.points;
      }
    }

    return {
      monthTotals,
      requests: requests.map(toRedemptionEntity),
      rewards: rewards.map(toRewardEntity),
      settings: settings[0] ? toSettingsEntity(settings[0]) : null,
      totals,
    };
  }

  // Two ordered statements (earned marks, redemptions) merged in memory; one extra row tells whether another page exists.
  async readLedger(input: LedgerQuery): Promise<LedgerPage> {
    const { from, to } = monthBounds(input.month);
    const cursor = parseCursor(input.cursor);
    const query = {
      cursor,
      familyId: input.familyId,
      from,
      limit: input.limit + 1,
      to,
      userId: input.userId,
    };
    const [earned, redemptions, summary] = await Promise.all([
      this.datasource.readEarnedLines(query),
      this.datasource.readRedemptionLines(query),
      cursor
        ? Promise.resolve(undefined)
        : this.datasource.readLedgerSummary({
            familyId: input.familyId,
            from,
            to,
            userId: input.userId,
          }),
    ]);
    const lines: LedgerItemData[] = [
      ...earned.map(
        (row): LedgerItemData => ({
          ...(row.covered_user_name ? { coveredUserName: row.covered_user_name } : {}),
          date: day(row.done_on),
          id: row.id,
          kind: 'EARNED',
          points: row.points,
          routineName: row.routine_name,
          taskId: row.task_id,
          taskName: row.task_name,
          ...(row.weight === null ? {} : { weight: row.weight }),
        }),
      ),
      ...redemptions.map(
        (row): LedgerItemData => ({
          date: day(row.created_at),
          id: row.id,
          kind: 'REDEMPTION',
          points: row.points,
          ...(row.resolved_by_name ? { resolvedByName: row.resolved_by_name } : {}),
          rewardName: row.reward_name,
          status: row.status as RoutineRedemptionStatus,
        }),
      ),
    ].sort(compareLines);
    const items = lines.slice(0, input.limit);
    const last = items[items.length - 1];

    return {
      items,
      ...(lines.length > input.limit && last
        ? { nextCursor: `${last.date}|${last.kind}|${last.id}` }
        : {}),
      ...(summary ? { summary } : {}),
    };
  }

  async withLock<T>(familyId: string, work: (tx: PointsTx) => Promise<T>): Promise<T> {
    return this.datasource.withLock(familyId, async (unit) =>
      work({
        archiveReward: async (id, at) => unit.archiveReward(id, at),
        availableOf: async (userId) => unit.availableOf(familyId, userId),
        clearGoal: async (updatedById, at) =>
          toSettingsEntity(await unit.clearGoal(familyId, updatedById, at)),
        countActiveRewards: async () => unit.countActiveRewards(familyId),
        createRedemption: async (write) => toRedemptionEntity(await unit.createRedemption(write)),
        createReward: async (write) =>
          toRewardEntity(
            await unit.createReward(write, (await unit.maxRewardPosition(familyId)) + 1),
          ),
        findActiveRewardByKey: async (nameKey) => {
          const row = await unit.findActiveRewardByKey(familyId, nameKey);

          return row ? toRewardEntity(row) : null;
        },
        findRedemption: async (id) => {
          const row = await unit.findRedemption(id);

          return row ? toRedemptionEntity(row) : null;
        },
        findReward: async (id) => {
          const row = await unit.findReward(id);

          return row ? toRewardEntity(row) : null;
        },
        getSettings: async () => toSettingsEntity(await unit.getSettings(familyId)),
        markGoalReached: async (month) => unit.markGoalReached(familyId, month),
        monthEarned: async (month) => unit.monthEarned(familyId, month),
        resolveRedemption: async (id, patch) =>
          toRedemptionEntity(await unit.resolveRedemption(id, patch)),
        setEnabled: async (enabled, by, at) =>
          toSettingsEntity(await unit.setEnabled(familyId, enabled, by, at)),
        setGoal: async (goal, updatedById, at) =>
          toSettingsEntity(await unit.setGoal(familyId, goal, updatedById, at)),
        updateReward: async (id, patch) => toRewardEntity(await unit.updateReward(id, patch)),
      }),
    );
  }
}
