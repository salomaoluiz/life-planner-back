import {
  FinanceGoal,
  FinanceGoalMonth,
  FinanceGoalSource,
  FinanceGoalSourceKind,
  FinanceGoalSourceMode,
  OwnerType,
} from '@db/client';

export interface CreateGoalDatasourceParams {
  color?: null | string;
  created_by?: null | string;
  deadline_month: Date;
  icon?: null | string;
  item_day: number;
  name: string;
  notes?: null | string;
  origin_account_id?: null | string;
  owner: OwnerType;
  owner_id: string;
  sources: GoalSourceInput[];
  target: bigint;
}
export type GoalMonthRow = FinanceGoalMonth;
export interface GoalOwnerRow {
  owner: OwnerType;
  owner_id: string;
}
export type GoalRow = { sources: FinanceGoalSource[] } & FinanceGoal;
export interface GoalSourceInput {
  account_id?: null | string;
  asset_id?: null | string;
  baseline?: bigint | null;
  baseline_at?: Date | null;
  cap?: bigint | null;
  // A source that stays keeps its id (and so the links to it).
  id?: string;
  kind: FinanceGoalSourceKind;
  mode: FinanceGoalSourceMode;
  position: number;
}
export interface UpdateGoalDatasourceParams {
  archived_at?: Date | null;
  color?: null | string;
  deadline_month?: Date;
  icon?: null | string;
  item_day?: number;
  name?: string;
  notes?: null | string;
  origin_account_id?: null | string;
  sources?: GoalSourceInput[];
  target?: bigint;
}

// Spec 168: `finance_goals` (+ sources) and `finance_goal_months`.
export interface IFinanceGoalDatasource {
  count(owner: OwnerType, ownerId: string): Promise<number>;
  create(params: CreateGoalDatasourceParams): Promise<GoalRow>;
  deleteById(id: string): Promise<void>;
  deleteByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  findActive(): Promise<GoalRow[]>;
  findById(id: string): Promise<GoalRow | null>;
  findByIds(ids: string[]): Promise<GoalRow[]>;
  findByOwners(owners: GoalOwnerRow[], archived?: boolean): Promise<GoalRow[]>;
  findMonths(goalIds: string[], from: Date): Promise<GoalMonthRow[]>;
  findUnfrozenMonths(before: Date, goalIds?: string[]): Promise<GoalMonthRow[]>;
  freezeMonth(goalId: string, month: Date, cameIn: bigint): Promise<void>;
  setSkipped(goalId: string, month: Date, skipped: boolean): Promise<void>;
  update(id: string, params: UpdateGoalDatasourceParams): Promise<GoalRow>;
  upsertMonth(params: {
    goal_id: string;
    month: Date;
    needed: bigint;
    saved_at_start: bigint;
  }): Promise<void>;
}
