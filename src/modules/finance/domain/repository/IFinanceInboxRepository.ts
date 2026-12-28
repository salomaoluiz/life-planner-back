import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import InvestmentReinvestmentSettingsEntity from '@finance/domain/entity/InvestmentReinvestmentSettingsEntity';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { FinanceInboxKind, FinanceInboxSource, FinanceInboxStatus } from '@finance/domain/enum';
import { CurrencyCode } from '@finance/domain/enum/Currency';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface CreateInboxItemRepositoryParams {
  accountId?: null | string;
  amount: number;
  assetId?: null | string;
  categoryId?: null | string;
  createdBy?: null | string;
  creditCardId?: null | string;
  currency: CurrencyCode;
  date: string;
  dedupKey?: null | string;
  description: string;
  financingId?: null | string;
  goalId?: null | string;
  kind: FinanceInboxKind;
  missingFxCount?: number;
  month?: null | string;
  owner: OwnerType;
  ownerId: string;
  source: FinanceInboxSource;
  sourceText?: null | string;
  toAccountId?: null | string;
  tokenId?: null | string;
}
export interface FindReinvestmentMonthRepositoryParams {
  // `YYYY-MM-01`
  month: string;
  owner: OwnerType;
  ownerId: string;
}
export interface RecentApiItemRepositoryParams {
  dedupKey: string;
  since: Date;
  tokenId: string;
}
export interface ReinvestmentSyncItem {
  amount: number;
  discardedAmount: null | number;
  id: string;
  status: FinanceInboxStatus;
}
export interface ReinvestmentSyncState {
  items: ReinvestmentSyncItem[];
  // Undefined when the owner has no settings row (reinvestment off).
  settings: InvestmentReinvestmentSettingsEntity | undefined;
}
// `undefined` keeps the column, `null` clears it.
export interface UpdateInboxItemRepositoryParams {
  accountId?: null | string;
  amount?: number;
  assetId?: null | string;
  categoryId?: null | string;
  creditCardId?: null | string;
  // Spec 168: `YYYY-MM-DD`, a GOAL item follows the item day of its goal.
  date?: string;
  description?: string;
  discardedAmount?: null | number;
  discardedAt?: Date | null;
  discardedBy?: null | string;
  // Spec 168: a GOAL item switches between TRANSFER and CONTRIBUTION when its first source changes.
  kind?: FinanceInboxKind;
  missingFxCount?: number;
  recordedAt?: Date | null;
  recordedBy?: null | string;
  sourceText?: null | string;
  status?: FinanceInboxStatus;
  toAccountId?: null | string;
  transactionId?: null | string;
}

// Spec 165: the "To record" inbox. Items never enter the finance totals; recording one creates a transaction.
export type IFinanceInboxRepository = {
  countOpenInboxItems(owners: OwnerAccess[]): Promise<number>;
  createInboxItem(params: CreateInboxItemRepositoryParams): Promise<FinanceInboxItemEntity>;
  // Daily cleanup: RECORDED/DISCARDED items changed before `before`; returns the rows deleted.
  deleteClosedInboxItems(before: Date): Promise<number>;
  // Spec 168 FR 20: the OPEN GOAL items of months before `month` (`YYYY-MM-01`), of the goals or of every goal.
  deleteInboxItem(id: string): Promise<void>;
  deleteOpenGoalItemsBefore(month: string, goalIds?: string[]): Promise<number>;
  // Spec 167 FR 13: the FINANCING items of these financings for one month `YYYY-MM-01`, every status.
  findFinancingItems(financingIds: string[], month: string): Promise<FinanceInboxItemEntity[]>;
  // Spec 168 FR 14: the GOAL items of these goals for one month `YYYY-MM-01`, every status.
  findGoalItems(goalIds: string[], month: string): Promise<FinanceInboxItemEntity[]>;
  findInboxItemById(id: string): Promise<FinanceInboxItemEntity | undefined>;
  findOpenInboxItems(owners: OwnerAccess[]): Promise<FinanceInboxItemEntity[]>;
  // Spec 172: the REINVESTMENT items of the owners for one month `YYYY-MM-01`, every status, in ONE query (no lock).
  findReinvestmentItems(owners: OwnerAccess[], month: string): Promise<FinanceInboxItemEntity[]>;
  // REINVESTMENT items of one owner and month, every status (the sync reads the recorded and discarded ones too).
  findReinvestmentMonthItems(
    params: FindReinvestmentMonthRepositoryParams,
  ): Promise<FinanceInboxItemEntity[]>;
  // Spec 165 FR 15: locks the settings row FOR UPDATE and reads the settings with the month's items in one statement.
  findReinvestmentForSync(
    params: FindReinvestmentMonthRepositoryParams,
  ): Promise<ReinvestmentSyncState>;
  // Dedup of external creates (FR 28): same token and dedup key created at or after `since`.
  findRecentApiItem(
    params: RecentApiItemRepositoryParams,
  ): Promise<FinanceInboxItemEntity | undefined>;
  updateInboxItem(
    id: string,
    params: UpdateInboxItemRepositoryParams,
  ): Promise<FinanceInboxItemEntity>;
};
