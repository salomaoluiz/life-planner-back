import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import InvestmentReinvestmentSettingsEntity from '@finance/domain/entity/InvestmentReinvestmentSettingsEntity';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { FinanceInboxKind, FinanceInboxSource, FinanceInboxStatus } from '@finance/domain/enum';
import { CurrencyCode } from '@finance/domain/enum/Currency';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface CreateInboxItemRepositoryParams {
  accountId?: null | string;
  amount: number;
  categoryId?: null | string;
  createdBy?: null | string;
  creditCardId?: null | string;
  currency: CurrencyCode;
  date: string;
  dedupKey?: null | string;
  description: string;
  financingId?: null | string;
  kind: FinanceInboxKind;
  missingFxCount?: number;
  month?: null | string;
  owner: OwnerType;
  ownerId: string;
  source: FinanceInboxSource;
  sourceText?: null | string;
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
  categoryId?: null | string;
  creditCardId?: null | string;
  description?: string;
  discardedAmount?: null | number;
  discardedAt?: Date | null;
  discardedBy?: null | string;
  missingFxCount?: number;
  recordedAt?: Date | null;
  recordedBy?: null | string;
  sourceText?: null | string;
  status?: FinanceInboxStatus;
  transactionId?: null | string;
}

// Spec 165: the "To record" inbox. Items never enter the finance totals; recording one creates a transaction.
export type IFinanceInboxRepository = {
  countOpenInboxItems(owners: OwnerAccess[]): Promise<number>;
  createInboxItem(params: CreateInboxItemRepositoryParams): Promise<FinanceInboxItemEntity>;
  // Daily cleanup: RECORDED/DISCARDED items changed before `before`; returns the rows deleted.
  deleteClosedInboxItems(before: Date): Promise<number>;
  deleteInboxItem(id: string): Promise<void>;
  // Spec 167 FR 13: the FINANCING items of these financings for one month `YYYY-MM-01`, every status.
  findFinancingItems(financingIds: string[], month: string): Promise<FinanceInboxItemEntity[]>;
  findInboxItemById(id: string): Promise<FinanceInboxItemEntity | undefined>;
  findOpenInboxItems(owners: OwnerAccess[]): Promise<FinanceInboxItemEntity[]>;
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
