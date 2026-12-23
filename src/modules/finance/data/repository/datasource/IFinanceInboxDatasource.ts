import { FinanceInboxItem, OwnerType } from '@db/client';

export interface CreateInboxItemDatasourceParams {
  account_id?: null | string;
  amount: number;
  asset_id?: null | string;
  category_id?: null | string;
  created_by?: null | string;
  credit_card_id?: null | string;
  currency: string;
  date: Date;
  dedup_key?: null | string;
  description: string;
  financing_id?: null | string;
  goal_id?: null | string;
  kind: FinanceInboxItem['kind'];
  missing_fx_count?: number;
  month?: Date | null;
  owner: OwnerType;
  owner_id: string;
  source: FinanceInboxItem['source'];
  source_text?: null | string;
  to_account_id?: null | string;
  token_id?: null | string;
}
export type FinanceInboxItemWithToken = {
  token?: { name: string } | null;
} & FinanceInboxItem;
export interface FindReinvestmentMonthDatasourceParams {
  month: Date;
  owner: OwnerType;
  owner_id: string;
}
export interface IFinanceInboxDatasource {
  countOpen(owners: InboxOwnerRow[]): Promise<number>;
  create(params: CreateInboxItemDatasourceParams): Promise<FinanceInboxItemWithToken>;
  // Daily cleanup: RECORDED/DISCARDED items changed before `before`; returns the rows deleted.
  deleteById(id: string): Promise<void>;
  deleteClosed(before: Date): Promise<number>;
  // Spec 168 FR 20: the OPEN GOAL items of months before `month`.
  deleteOpenGoalBefore(month: Date, goalIds?: string[]): Promise<number>;
  findById(id: string): Promise<FinanceInboxItemWithToken | null>;
  // Spec 168: GOAL items of the goals in one month (every status).
  findGoalMonth(goalIds: string[], month: Date): Promise<FinanceInboxItemWithToken[]>;
  // Spec 167: FINANCING items of the financings in one month (every status).
  findFinancingMonth(financingIds: string[], month: Date): Promise<FinanceInboxItemWithToken[]>;
  findOpen(owners: InboxOwnerRow[]): Promise<FinanceInboxItemWithToken[]>;
  findRecentApiItem(
    params: RecentApiItemDatasourceParams,
  ): Promise<FinanceInboxItemWithToken | null>;
  findReinvestmentMonth(
    params: FindReinvestmentMonthDatasourceParams,
  ): Promise<FinanceInboxItemWithToken[]>;
  findReinvestmentMonthByOwners(
    owners: InboxOwnerRow[],
    month: Date,
  ): Promise<FinanceInboxItemWithToken[]>;
  // Spec 165 FR 15: locks the settings row FOR UPDATE and returns it with the REINVESTMENT items of the month (one
  // statement, so concurrent income writes of the same owner serialize before deciding the open item).
  findReinvestmentForSync(
    params: FindReinvestmentMonthDatasourceParams,
  ): Promise<ReinvestmentForSyncRow[]>;
  update(id: string, params: UpdateInboxItemDatasourceParams): Promise<FinanceInboxItemWithToken>;
}
export interface InboxOwnerRow {
  owner: OwnerType;
  owner_id: string;
}
export interface RecentApiItemDatasourceParams {
  dedup_key: string;
  since: Date;
  token_id: string;
}
export interface ReinvestmentForSyncRow {
  amount: null | number;
  discarded_amount: null | number;
  id: null | string;
  settings_account_id: null | string;
  settings_category_id: null | string;
  settings_enabled: boolean;
  settings_updated_at: Date;
  status: null | string;
}
export interface UpdateInboxItemDatasourceParams {
  account_id?: null | string;
  amount?: number;
  asset_id?: null | string;
  category_id?: null | string;
  credit_card_id?: null | string;
  date?: Date;
  description?: string;
  discarded_amount?: null | number;
  discarded_at?: Date | null;
  discarded_by?: null | string;
  kind?: FinanceInboxItem['kind'];
  missing_fx_count?: number;
  recorded_at?: Date | null;
  recorded_by?: null | string;
  source_text?: null | string;
  status?: FinanceInboxItem['status'];
  to_account_id?: null | string;
  transaction_id?: null | string;
}
