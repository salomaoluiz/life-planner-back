import { RoutinePointsSettingsEntity } from '@routine/domain/entity/RoutinePointsSettingsEntity';
import { RoutineRedemptionEntity } from '@routine/domain/entity/RoutineRedemptionEntity';
import { RoutineRewardEntity } from '@routine/domain/entity/RoutineRewardEntity';
import { RoutineRedemptionResolution, RoutineRedemptionStatus } from '@routine/domain/enum';

// Spec 189: what every points write runs against. Request, confirm, refuse, cancel, the switch, the goal and the rewards run inside
// `withLock`, which locks the family's settings row (`FOR UPDATE`), so two requests cannot overspend.
export interface IRoutinePointsRepository {
  // Spec 189 B6: the REQUESTED rows of the member become CANCELLED / MEMBER_LEFT; returns how many.
  cancelOpenByMember(familyId: string, userId: string, at: Date): Promise<number>;
  // Account deletion: the user's open requests go (the closed ones keep their snapshot names).
  deleteOpenByUser(userId: string): Promise<number>;
  // Family delete: rewards, redemptions and settings.
  deleteByFamily(familyId: string): Promise<void>;
  // A plain read (no lock) to learn the family of a reward or a request before the locked re-read.
  findRedemption(id: string): Promise<null | RoutineRedemptionEntity>;
  findReward(id: string): Promise<null | RoutineRewardEntity>;
  // ONE statement: the settings of the families (only the ones with a row).
  findSettingsByFamilies(familyIds: string[]): Promise<RoutinePointsSettingsEntity[]>;
  // The overview in ONE marks statement (GROUPING SETS), ONE redemption-sums statement, the rewards and the open requests.
  readOverview(input: {
    familyId: string;
    month: string;
    months: string[];
  }): Promise<PointsOverviewData>;
  // Two ordered statements (earned marks, redemptions) merged in memory; the cursor is `date|kind|id`.
  readLedger(input: LedgerQuery): Promise<LedgerPage>;
  // ONE statement: the settings of the families with points on, the earned points of the month of the ones with a goal and the
  // open requests the user can answer.
  readHomePoints(input: {
    familyIds: string[];
    month: string;
    userId: string;
  }): Promise<HomePointsRow[]>;
  withLock<T>(familyId: string, work: (tx: PointsTx) => Promise<T>): Promise<T>;
}
// Spec 189: set when a write made the family cross its monthly goal (the API layer sends the push once).
export interface GoalReached {
  earned: number;
  familyId: string;
  goalPoints: number;
  month: string;
  reward: string;
}
export interface HomePointsRow {
  earned: number;
  familyId: string;
  goalPoints: null | number;
  goalReachedMonth: null | string;
  goalReward: null | string;
  toAnswer: number;
}
export interface LedgerItemData {
  coveredUserName?: string;
  date: string;
  id: string;
  kind: 'EARNED' | 'REDEMPTION';
  points: number;
  // EARNED
  routineName?: string;
  taskId?: string;
  taskName?: string;
  weight?: number;
  // REDEMPTION
  resolvedByName?: string;
  rewardName?: string;
  status?: RoutineRedemptionStatus;
}
export interface LedgerPage {
  items: LedgerItemData[];
  nextCursor?: string;
  // First page only.
  summary?: { earned: number; reserved: number; spent: number };
}
export interface LedgerQuery {
  cursor?: string;
  familyId: string;
  limit: number;
  month: string;
  userId: string;
}
export interface PointsOverviewData {
  // Points earned per month (the current one and the last closed ones).
  monthTotals: { earned: number; month: string }[];
  // Open requests, oldest first.
  requests: RoutineRedemptionEntity[];
  rewards: RoutineRewardEntity[];
  settings: null | RoutinePointsSettingsEntity;
  // Per member: earned (all time), earned this month, spent (CONFIRMED) and reserved (REQUESTED).
  totals: Map<string, PointsTotals>;
}
export interface PointsTotals {
  earned: number;
  earnedThisMonth: number;
  reserved: number;
  spent: number;
}
export interface PointsTx {
  archiveReward(id: string, at: Date): Promise<void>;
  // The earned, spent and reserved points of one member (ONE statement).
  availableOf(userId: string): Promise<{ earned: number; reserved: number; spent: number }>;
  clearGoal(updatedById: string, at: Date): Promise<RoutinePointsSettingsEntity>;
  countActiveRewards(): Promise<number>;
  createRedemption(write: RedemptionWrite): Promise<RoutineRedemptionEntity>;
  createReward(write: RewardWrite): Promise<RoutineRewardEntity>;
  // The active reward with the name key, if any.
  findActiveRewardByKey(nameKey: string): Promise<null | RoutineRewardEntity>;
  findRedemption(id: string): Promise<null | RoutineRedemptionEntity>;
  findReward(id: string): Promise<null | RoutineRewardEntity>;
  // The settings row (the lock creates it disabled when absent).
  getSettings(): Promise<RoutinePointsSettingsEntity>;
  // The points every member of the family earned in `month`.
  monthEarned(month: string): Promise<number>;
  // Conditional `UPDATE ... WHERE goal_reached_month IS DISTINCT FROM month`; true when it changed the row.
  markGoalReached(month: string): Promise<boolean>;
  resolveRedemption(id: string, patch: RedemptionPatch): Promise<RoutineRedemptionEntity>;
  setEnabled(enabled: boolean, by: string, at: Date): Promise<RoutinePointsSettingsEntity>;
  setGoal(
    goal: { points: number; reward: string },
    updatedById: string,
    at: Date,
  ): Promise<RoutinePointsSettingsEntity>;
  updateReward(id: string, patch: RewardPatch): Promise<RoutineRewardEntity>;
}
export interface RedemptionPatch {
  refuseReason: null | string;
  resolution: null | RoutineRedemptionResolution;
  resolvedAt: Date;
  resolvedById: null | string;
  resolvedByName: null | string;
  status: RoutineRedemptionStatus;
}
export interface RedemptionWrite {
  familyId: string;
  note: null | string;
  points: number;
  requestedById: string;
  requestedByName: string;
  rewardId: string;
  rewardName: string;
}
export interface RewardPatch {
  description?: null | string;
  name?: string;
  nameKey?: string;
  points?: number;
}
export interface RewardWrite {
  createdById: string;
  description: null | string;
  familyId: string;
  name: string;
  nameKey: string;
  points: number;
}
