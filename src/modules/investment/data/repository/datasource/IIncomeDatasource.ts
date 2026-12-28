import {
  FinancialCategory,
  FinancialCategoryScope,
  InvestmentAsset,
  InvestmentIncome,
  InvestmentIncomeEvent,
  InvestmentIncomeSeries,
  InvestmentIncomeSuggestion,
} from '@db/client';
import { PositionColumns } from '@investment/data/datasource/mapper/InvestmentMapper';
import {
  IncomeEventUpsert,
  IncomeFilter,
  WriteIncomeParams,
} from '@investment/domain/entity/IncomeEntity';
import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export type CategoryRow = { scopes: FinancialCategoryScope[] } & FinancialCategory;
export type DashboardIncomeRow = Pick<
  InvestmentIncome,
  'asset_id' | 'currency' | 'net_amount' | 'payment_date' | 'received' | 'type'
>;
export type IIncomeDatasource = {
  countPendingSuggestions(assetId: string, today: string): Promise<number>;
  countPendingSuggestionsByAssets(assetIds: string[], today: string): Promise<number>;
  createSuggestions(
    rows: { asset_id: string; event_id: string; quantity: string }[],
  ): Promise<number>;
  deleteIncome(id: string, actorUserId?: string): Promise<void>;
  // fix-8: deletes the PENDING suggestions whose event has no payment date or one before `today`; returns the count.
  deleteStaleSuggestions(today: string): Promise<number>;
  findCategoryById(id: string): Promise<CategoryRow | null>;
  findDefaultAccountId(assetId: string): Promise<null | string>;
  findEvents(
    keys: { market: string; ticker: string }[],
    sinceExDate: Date,
  ): Promise<InvestmentIncomeEvent[]>;
  // Spec 110: every income of the owners' assets dated in [from, to], paid or not, scalars only.
  findDashboardIncomes(owners: OwnerAccess[], from: Date, to: Date): Promise<DashboardIncomeRow[]>;
  findIncomeById(id: string): Promise<IncomeRow | null>;
  findIncomeByTransactionId(
    transactionId: string,
  ): Promise<null | Pick<InvestmentIncome, 'asset_id' | 'id'>>;
  findIncomes(filter: IncomeFilter): Promise<IncomeRow[]>;
  findLastIncomeCategoryId(owner: OwnerType, ownerId: string, type: string): Promise<null | string>;
  findMonthIncomesByOwners(
    owners: OwnerAccess[],
    from: Date,
    to: Date,
  ): Promise<Pick<InvestmentIncome, 'currency' | 'net_amount' | 'payment_date' | 'received'>[]>;
  // Spec 165 FR 11: one grouped query over the received incomes of the owner's assets between two calendar days.
  findPendingSuggestionEstimates(params: {
    from: string;
    owner: OwnerType;
    ownerId: string;
    to: string;
  }): Promise<PendingSuggestionEstimateRow[]>;
  findPendingSuggestions(assetIds: string[], today: string): Promise<SuggestionRow[]>;
  findPlannedIncomeGroups(params: {
    from: string;
    owner: OwnerType;
    ownerId: string;
    to: string;
  }): Promise<ReceivedIncomeGroupRow[]>;
  findReceivedIncomeGroups(params: {
    from: string;
    owner: OwnerType;
    ownerId: string;
    to: string;
  }): Promise<ReceivedIncomeGroupRow[]>;
  findSuggestionById(id: string): Promise<null | SuggestionRow>;
  findSuggestionInputs(keys: { market: string; ticker: string }[]): Promise<SuggestionInputsRow>;
  incomeTotals(
    assetId: string,
    yearFrom: Date,
    yearTo: Date,
  ): Promise<{ planned: number; received: number }>;
  rejectSuggestion(id: string, userId: string): Promise<void>;
  runExclusive(key: number, fn: () => Promise<void>): Promise<boolean>;
  sumReceivedByAsset(
    assetId: string,
    from: Date,
    to: Date,
  ): Promise<{ currency: string; netAmount: number }[]>;
  upsertEvents(rows: IncomeEventUpsert[]): Promise<InvestmentIncomeEvent[]>;
  writeIncome(params: WriteIncomeParams): Promise<string>;
};
export type IncomeRow = {
  asset: Pick<InvestmentAsset, 'asset_class'>;
  transaction: { account_id: null | string; category_id: string; paid: boolean | null } | null;
} & InvestmentIncome;
export interface PendingSuggestionEstimateRow {
  amount_per_unit: string;
  currency: string;
  payment_date: string;
  quantity: string;
}
export interface ReceivedIncomeGroupRow {
  count: number;
  currency: string;
  net_amount: number;
  payment_date: string;
}
export interface SuggestionInputsRow {
  assets: {
    asset_class: InvestmentAsset['asset_class'];
    asset_id: string;
    market: string;
    operations: PositionColumns[];
    ticker: string;
  }[];
  existing: { asset_id: string; event_id: string }[];
  incomes: Pick<InvestmentIncome, 'asset_id' | 'ex_date' | 'payment_date' | 'series_id' | 'type'>[];
  series: InvestmentIncomeSeries[];
}
export type SuggestionRow = { event: InvestmentIncomeEvent } & InvestmentIncomeSuggestion;
