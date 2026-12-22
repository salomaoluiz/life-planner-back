import GoalEntity from '@finance/domain/entity/GoalEntity';
import GoalMonthEntity from '@finance/domain/entity/GoalMonthEntity';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { GoalSourceKind, GoalSourceMode } from '@finance/domain/service/GoalSavings';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// A source as the form sends it, after the use case decided its baseline. `id` is kept for a source that stays.
export interface CreateGoalRepositoryParams {
  color?: null | string;
  createdBy?: null | string;
  // `YYYY-MM`
  deadlineMonth: string;
  icon?: null | string;
  itemDay: number;
  name: string;
  notes?: null | string;
  originAccountId?: null | string;
  owner: OwnerType;
  ownerId: string;
  sources: GoalSourceWrite[];
  target: number;
}
export interface FreezeGoalMonthRepositoryParams {
  cameIn: number;
  goalId: string;
  // `YYYY-MM`
  month: string;
}
export interface GoalSourceWrite {
  accountId?: null | string;
  assetId?: null | string;
  baseline?: null | number;
  baselineAt?: Date | null;
  cap?: null | number;
  id?: string;
  kind: GoalSourceKind;
  mode: GoalSourceMode;
}
export type GoalStatusFilter = 'ACTIVE' | 'ARCHIVED';
// `undefined` keeps the column, `null` clears it. `sources` replaces the whole list in the order sent.
export interface UpdateGoalRepositoryParams {
  archivedAt?: Date | null;
  color?: null | string;
  deadlineMonth?: string;
  icon?: null | string;
  itemDay?: number;
  name?: string;
  notes?: null | string;
  originAccountId?: null | string;
  sources?: GoalSourceWrite[];
  target?: number;
}
export interface UpsertGoalMonthRepositoryParams {
  goalId: string;
  month: string;
  needed: number;
  savedAtStart: number;
}

// Spec 168: goals, their sources and their monthly rows.
export type IFinanceGoalRepository = {
  countGoalsByOwner(access: Pick<OwnerAccess, 'owner' | 'ownerId'>): Promise<number>;
  createGoal(params: CreateGoalRepositoryParams): Promise<GoalEntity>;
  deleteGoal(id: string): Promise<void>;
  // Account and family deletion; idempotent. Returns the goals deleted.
  deleteGoalsByOwner(access: Pick<OwnerAccess, 'owner' | 'ownerId'>): Promise<number>;
  // Freezes `came_in` of a past month (written once; a frozen month is left as it is).
  freezeGoalMonth(params: FreezeGoalMonthRepositoryParams): Promise<void>;
  // Every non-archived goal (the monthly job).
  findActiveGoals(): Promise<GoalEntity[]>;
  findGoalById(id: string): Promise<GoalEntity | undefined>;
  // The monthly rows of the goals from `fromMonth` (`YYYY-MM`) on, oldest first.
  findGoalMonths(goalIds: string[], fromMonth: string): Promise<GoalMonthEntity[]>;
  findGoalsByIds(ids: string[]): Promise<GoalEntity[]>;
  // The goals of the owners; without `status` both lists.
  findGoalsByOwners(owners: OwnerAccess[], status?: GoalStatusFilter): Promise<GoalEntity[]>;
  // The rows before `beforeMonth` whose `came_in` is not frozen yet (of the goals, or of every goal).
  findUnfrozenGoalMonths(beforeMonth: string, goalIds?: string[]): Promise<GoalMonthEntity[]>;
  setGoalMonthSkipped(goalId: string, month: string, skipped: boolean): Promise<void>;
  updateGoal(id: string, params: UpdateGoalRepositoryParams): Promise<GoalEntity>;
  // Creates the row of the month or replaces its `needed` and `saved_at_start` (an edit, FR 3); `came_in` is kept.
  upsertGoalMonth(params: UpsertGoalMonthRepositoryParams): Promise<void>;
};
