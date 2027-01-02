import { Prisma } from '@db/client';
import {
  RedemptionPatch,
  RedemptionWrite,
  RewardPatch,
  RewardWrite,
} from '@routine/domain/repository';

export interface EarnedLineRow {
  covered_user_name: null | string;
  done_on: Date;
  id: string;
  points: number;
  routine_name: string;
  task_id: string;
  task_name: string;
  weight: null | number;
}
export interface HomePointsDbRow {
  earned: number;
  family_id: string;
  goal_points: null | number;
  goal_reached_month: null | string;
  goal_reward: null | string;
  to_answer: number;
}
export interface IPointsUnitDatasource {
  archiveReward(id: string, at: Date): Promise<void>;
  availableOf(
    familyId: string,
    userId: string,
  ): Promise<{ earned: number; reserved: number; spent: number }>;
  clearGoal(familyId: string, updatedById: string, at: Date): Promise<SettingsRow>;
  countActiveRewards(familyId: string): Promise<number>;
  createRedemption(write: RedemptionWrite): Promise<RedemptionRow>;
  createReward(write: RewardWrite, position: number): Promise<RewardRow>;
  findActiveRewardByKey(familyId: string, nameKey: string): Promise<null | RewardRow>;
  findRedemption(id: string): Promise<null | RedemptionRow>;
  findReward(id: string): Promise<null | RewardRow>;
  getSettings(familyId: string): Promise<SettingsRow>;
  markGoalReached(familyId: string, month: string): Promise<boolean>;
  maxRewardPosition(familyId: string): Promise<number>;
  monthEarned(familyId: string, month: string): Promise<number>;
  resolveRedemption(id: string, patch: RedemptionPatch): Promise<RedemptionRow>;
  setEnabled(familyId: string, enabled: boolean, by: string, at: Date): Promise<SettingsRow>;
  setGoal(
    familyId: string,
    goal: { points: number; reward: string },
    updatedById: string,
    at: Date,
  ): Promise<SettingsRow>;
  updateReward(id: string, patch: RewardPatch): Promise<RewardRow>;
}
export interface IRoutinePointsDatasource {
  cancelOpenByMember(familyId: string, userId: string, at: Date): Promise<number>;
  deleteByFamily(familyId: string): Promise<void>;
  deleteOpenByUser(userId: string): Promise<number>;
  findRedemption(id: string): Promise<null | RedemptionRow>;
  findReward(id: string): Promise<null | RewardRow>;
  findSettingsByFamilies(familyIds: string[]): Promise<SettingsRow[]>;
  readEarnedLines(input: {
    cursor?: { date: string; id: string; kind: string };
    familyId: string;
    from: string;
    limit: number;
    to: string;
    userId: string;
  }): Promise<EarnedLineRow[]>;
  readHomePoints(input: {
    familyIds: string[];
    month: string;
    userId: string;
  }): Promise<HomePointsDbRow[]>;
  readLedgerSummary(input: {
    familyId: string;
    from: string;
    to: string;
    userId: string;
  }): Promise<{ earned: number; reserved: number; spent: number }>;
  readMarksTotals(input: {
    familyId: string;
    month: string;
    months: string[];
  }): Promise<MarkTotalsRow[]>;
  readOpenRequests(familyId: string): Promise<RedemptionRow[]>;
  readRedemptionLines(input: {
    cursor?: { date: string; id: string; kind: string };
    familyId: string;
    from: string;
    limit: number;
    to: string;
    userId: string;
  }): Promise<RedemptionRow[]>;
  readRedemptionSums(familyId: string): Promise<RedemptionSumRow[]>;
  readRewards(familyId: string): Promise<RewardRow[]>;
  withLock<T>(familyId: string, work: (unit: IPointsUnitDatasource) => Promise<T>): Promise<T>;
}
// One row of the GROUPING SETS statement: a member (`month` null) or a month (`user_id` null).
export interface MarkTotalsRow {
  month: null | string;
  points: number;
  this_month: null | number;
  user_id: null | string;
}
export type RedemptionRow = Prisma.RoutineRewardRedemptionGetPayload<object>;
export interface RedemptionSumRow {
  points: number;
  requested_by_id: null | string;
  status: string;
}
export type RewardRow = Prisma.RoutineRewardGetPayload<object>;
export type SettingsRow = Prisma.RoutinePointsSettingsGetPayload<object>;
