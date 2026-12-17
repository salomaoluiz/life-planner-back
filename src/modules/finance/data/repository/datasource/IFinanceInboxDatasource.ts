import { FinanceInboxItem, OwnerType } from '@db/client';

export interface CreateInboxItemDatasourceParams {
  account_id?: null | string;
  amount: number;
  category_id?: null | string;
  credit_card_id?: null | string;
  currency: string;
  date: Date;
  dedup_key?: null | string;
  description: string;
  kind: FinanceInboxItem['kind'];
  missing_fx_count?: number;
  month?: Date | null;
  owner: OwnerType;
  owner_id: string;
  source: FinanceInboxItem['source'];
  source_text?: null | string;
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
  findById(id: string): Promise<FinanceInboxItemWithToken | null>;
  findOpen(owners: InboxOwnerRow[]): Promise<FinanceInboxItemWithToken[]>;
  findRecentApiItem(
    params: RecentApiItemDatasourceParams,
  ): Promise<FinanceInboxItemWithToken | null>;
  findReinvestmentMonth(
    params: FindReinvestmentMonthDatasourceParams,
  ): Promise<FinanceInboxItemWithToken[]>;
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
export interface UpdateInboxItemDatasourceParams {
  account_id?: null | string;
  amount?: number;
  category_id?: null | string;
  credit_card_id?: null | string;
  description?: string;
  discarded_amount?: null | number;
  discarded_at?: Date | null;
  discarded_by?: null | string;
  recorded_at?: Date | null;
  recorded_by?: null | string;
  source_text?: null | string;
  status?: FinanceInboxItem['status'];
  transaction_id?: null | string;
}
