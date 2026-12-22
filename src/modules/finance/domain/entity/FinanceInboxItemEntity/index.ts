import { FinanceInboxKind, FinanceInboxSource, FinanceInboxStatus } from '@finance/domain/enum';
import { CurrencyCode, DEFAULT_CURRENCY } from '@finance/domain/enum/Currency';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

interface IFinanceInboxItemEntity {
  accountId?: null | string;
  amount: number;
  assetId?: null | string;
  categoryId?: null | string;
  createdAt: Date;
  createdBy?: null | string;
  creditCardId?: null | string;
  currency?: CurrencyCode;
  // Calendar date `YYYY-MM-DD`.
  date: string;
  dedupKey?: null | string;
  description: string;
  discardedAmount?: null | number;
  discardedAt?: Date | null;
  discardedBy?: null | string;
  // Spec 167: the financing of a FINANCING item.
  financingId?: null | string;
  // Spec 168: the goal of a GOAL item, the account a TRANSFER item goes to and the asset a CONTRIBUTION item buys.
  goalId?: null | string;
  id: string;
  kind: FinanceInboxKind;
  missingFxCount?: number;
  // `YYYY-MM-01` for a REINVESTMENT item; null otherwise.
  month?: null | string;
  owner: OwnerType;
  ownerId: string;
  recordedAt?: Date | null;
  recordedBy?: null | string;
  source: FinanceInboxSource;
  sourceText?: null | string;
  status?: FinanceInboxStatus;
  toAccountId?: null | string;
  tokenId?: null | string;
  tokenName?: null | string;
  transactionId?: null | string;
  updatedAt: Date;
}

// Spec 165: an item waiting to be recorded ("To record" inbox). It is not a transaction until the user records it.
class FinanceInboxItemEntity {
  accountId: null | string;
  // Integer cents, always > 0.
  amount: number;
  assetId: null | string;
  categoryId: null | string;
  createdAt: Date;
  createdBy: null | string;
  creditCardId: null | string;
  currency: CurrencyCode;
  // Calendar date `YYYY-MM-DD`.
  date: string;
  dedupKey: null | string;
  description: string;
  discardedAmount: null | number;
  discardedAt: Date | null;
  discardedBy: null | string;
  financingId: null | string;
  goalId: null | string;
  id: string;
  kind: FinanceInboxKind;
  missingFxCount: number;
  month: null | string;
  owner: OwnerType;
  ownerId: string;
  recordedAt: Date | null;
  recordedBy: null | string;
  source: FinanceInboxSource;
  sourceText: null | string;
  status: FinanceInboxStatus;
  toAccountId: null | string;
  tokenId: null | string;
  // Name of the token that created an API item (join, read only).
  tokenName: null | string;
  transactionId: null | string;
  updatedAt: Date;

  constructor(params: IFinanceInboxItemEntity) {
    this.accountId = params.accountId ?? null;
    this.amount = params.amount;
    this.assetId = params.assetId ?? null;
    this.categoryId = params.categoryId ?? null;
    this.createdAt = params.createdAt;
    this.createdBy = params.createdBy ?? null;
    this.creditCardId = params.creditCardId ?? null;
    this.currency = params.currency ?? DEFAULT_CURRENCY;
    this.date = params.date;
    this.dedupKey = params.dedupKey ?? null;
    this.description = params.description;
    this.discardedAmount = params.discardedAmount ?? null;
    this.discardedAt = params.discardedAt ?? null;
    this.discardedBy = params.discardedBy ?? null;
    this.financingId = params.financingId ?? null;
    this.goalId = params.goalId ?? null;
    this.id = params.id;
    this.kind = params.kind;
    this.missingFxCount = params.missingFxCount ?? 0;
    this.month = params.month ?? null;
    this.owner = params.owner;
    this.ownerId = params.ownerId;
    this.recordedAt = params.recordedAt ?? null;
    this.recordedBy = params.recordedBy ?? null;
    this.source = params.source;
    this.sourceText = params.sourceText ?? null;
    this.status = params.status ?? FinanceInboxStatus.OPEN;
    this.toAccountId = params.toAccountId ?? null;
    this.tokenId = params.tokenId ?? null;
    this.tokenName = params.tokenName ?? null;
    this.transactionId = params.transactionId ?? null;
    this.updatedAt = params.updatedAt;
  }
}

export default FinanceInboxItemEntity;
