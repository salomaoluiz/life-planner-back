import {
  IncomeCategory,
  IncomeEntity,
  IncomeEventEntity,
  IncomeEventUpsert,
  IncomeFilter,
  IncomeSuggestionEntity,
  IncomeSuggestionInputs,
  IncomeSummaryTotals,
  NewSuggestionRow,
  WriteIncomeParams,
} from '@investment/domain/entity/IncomeEntity';
import { InvestmentIncomeType } from '@investment/domain/enum';
import { QuoteMarket } from '@investment/domain/enum/QuoteMarket';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 134: one income of a month, planned or received.
export interface DashboardIncomeRow {
  assetId: string;
  currency: string;
  netAmount: number;
  paid: boolean;
  paymentDate: string;
  type: InvestmentIncomeType;
}
export interface MonthIncomeRow {
  currency: string;
  netAmount: number;
  paymentDate: string;
  received: boolean;
}
// Spec 172 FR 6: a PENDING suggestion with a future payment date, as `quantity x amountPerUnit` (decimal strings).
export interface PendingSuggestionEstimate {
  amountPerUnit: string;
  currency: string;
  paymentDate: string;
  quantity: string;
}
// Spec 165 FR 11: one received-income group of a day, currency and amount (`count` rows share the amount).
export interface ReceivedIncomeGroup {
  count: number;
  currency: string;
  netAmount: number;
  paymentDate: string;
}
// Spec 170: net amount (minor units of `currency`) received by one asset in a period.
export interface ReceivedIncomeSum {
  currency: string;
  netAmount: number;
}
// Spec 107. Every write runs in ONE database transaction with the finance row and the account ledger.
export type IIncomeRepository = {
  countPendingSuggestions(assetId: string, today: string): Promise<number>;
  // Spec 109: pending suggestions of several assets in one query.
  countPendingSuggestionsByAssets(assetIds: string[], today: string): Promise<number>;
  createSuggestions(rows: NewSuggestionRow[]): Promise<number>;
  // Removes the income and its finance row (ledger adjusted when it was paid); a suggestion becomes DISMISSED.
  // Spec 165: `actorUserId` is the acting user (locale of the reinvestment description).
  deleteIncome(id: string, actorUserId?: string): Promise<void>;
  // fix-8: deletes the PENDING suggestions whose event has no payment date or one before `today`; returns the count.
  deleteStaleSuggestions(today: string): Promise<number>;
  // The account of the earliest BUY of the asset that has a finance row.
  findCategoryById(id: string): Promise<IncomeCategory | undefined>;
  findDefaultAccountId(assetId: string): Promise<string | undefined>;
  findEvents(
    keys: { market: QuoteMarket; ticker: string }[],
    sinceExDate: string,
  ): Promise<IncomeEventEntity[]>;
  // Spec 110: the incomes of the owners' assets dated in [from, to], planned and received.
  findDashboardIncomes(
    owners: { owner: OwnerType; ownerId: string }[],
    from: string,
    to: string,
  ): Promise<DashboardIncomeRow[]>;
  findIncomeById(id: string): Promise<IncomeEntity | undefined>;
  findIncomeByTransactionId(
    transactionId: string,
  ): Promise<{ assetId: string; incomeId: string } | undefined>;
  findIncomes(filter: IncomeFilter): Promise<IncomeEntity[]>;
  // The category of the most recent income of the type in the owner (any asset).
  findLastIncomeCategoryId(
    owner: OwnerType,
    ownerId: string,
    type: InvestmentIncomeType,
  ): Promise<string | undefined>;
  // Specs 109/134: every income (received or planned) of the owners' assets paid in [from, to], four scalars each.
  findMonthIncomesByOwners(
    owners: { owner: OwnerType; ownerId: string }[],
    from: string,
    to: string,
  ): Promise<MonthIncomeRow[]>;
  // Spec 165 FR 11: received incomes of the owner's assets in the requested months, grouped by day, currency and amount.
  findPendingSuggestions(assetIds: string[], today: string): Promise<IncomeSuggestionEntity[]>;
  // Spec 172 FR 6: ONE query of the PENDING suggestions paid in the months (first to last).
  findPendingSuggestionEstimates(params: {
    months: string[];
    owner: OwnerType;
    ownerId: string;
  }): Promise<PendingSuggestionEstimate[]>;
  // Spec 172 FR 6: like the received groups but for incomes not received yet (every type, with or without finance).
  findPlannedIncomeGroups(params: {
    months: string[];
    owner: OwnerType;
    ownerId: string;
  }): Promise<ReceivedIncomeGroup[]>;
  findReceivedIncomeGroups(params: {
    months: string[];
    owner: OwnerType;
    ownerId: string;
  }): Promise<ReceivedIncomeGroup[]>;
  findSuggestionById(id: string): Promise<IncomeSuggestionEntity | undefined>;
  findSuggestionInputs(
    keys: { market: QuoteMarket; ticker: string }[],
  ): Promise<IncomeSuggestionInputs>;
  incomeTotals(assetId: string, yearFrom: string, yearTo: string): Promise<IncomeSummaryTotals>;
  rejectSuggestion(id: string, userId: string): Promise<void>;
  // Spec 170 FR 20: the incomes of ONE asset received in [from, to], one grouped query, summed per currency.
  sumReceivedByAsset(assetId: string, from: string, to: string): Promise<ReceivedIncomeSum[]>;
  // Runs `fn` only when no other instance holds the advisory lock; false when skipped.
  runExclusive(key: number, fn: () => Promise<void>): Promise<boolean>;
  upsertEvents(rows: IncomeEventUpsert[]): Promise<IncomeEventEntity[]>;
  writeIncome(params: WriteIncomeParams): Promise<string>;
};
