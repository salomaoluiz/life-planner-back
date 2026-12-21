import { DescriptionDictionaryEntry } from '@finance/domain/entity/DescriptionDictionaryEntry';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import TransactionEntity, {
  TransactionCategorySummary,
} from '@finance/domain/entity/TransactionEntity';
import { TransactionSource, TransactionType } from '@finance/domain/enum';
import { CurrencyCode } from '@finance/domain/enum/Currency';
import { LocalAmount } from '@finance/domain/service/LocalAmount';
import { SearchTerms } from '@finance/domain/service/TransactionSearch';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface DescriptionDictionaryQuery {
  from: string;
  limit: number;
  owners: OwnerAccess[];
  to: string;
  today: string;
}
export type IFinanceTransactionRepository = {
  countByAccountId(accountId: string): Promise<number>;
  countByCategoryIds(categoryIds: string[]): Promise<number>;
  countByCreditCardId(creditCardId: string): Promise<number>;
  // Spec 082: rows per (card, invoice month); a key with no rows is absent from the result.
  countCardPurchasesByInvoice(keys: CardInvoiceRef[]): Promise<CardInvoicePurchaseCount[]>;
  countTransactionsForExport(query: ExportQuery): Promise<number>;
  // Spec 047: every row in ONE database transaction (all or none); returns how many were written.
  createManyTransactions(rows: CreateTransactionRepositoryParams[]): Promise<number>;
  createTransaction(params: CreateTransactionRepositoryParams): Promise<TransactionEntity>;
  deleteTransaction(id: string): Promise<void>;
  existsByOwner(access: OwnerAccess): Promise<boolean>;
  // Spec 129: one entry per owner + description in [from, to], best `score` first, at most `limit`.
  findDescriptionDictionary(
    params: DescriptionDictionaryQuery,
  ): Promise<DescriptionDictionaryEntry[]>;
  findDuplicateCandidates(query: DuplicateQuery): Promise<DuplicateCandidate[]>;
  findTransactionById(id: string): Promise<TransactionEntity | undefined>;
  // Spec 085: the stored row without relations (one read), for the checks before an update or delete.
  // Spec 096 FR 10: the projected rows of one invoice, the ones that block paying it.
  findProjectedByInvoice(creditCardId: string, invoiceMonth: string): Promise<ProjectedPurchase[]>;
  findTransactionScalarsById(id: string): Promise<TransactionScalars | undefined>;
  // Spec 047: every row of the period by its own date (system rows included), `date` then `createdAt` ascending.
  findTransactionsForExport(query: ExportQuery): Promise<TransactionEntity[]>;
  // Sorted by `date` descending, then `createdAt` descending.
  // Spec 084: with `search` only the purchases matching the text, category ids or amount range.
  findCardPurchases(keys: CardInvoiceRef[], search?: SearchTerms): Promise<TransactionEntity[]>;
  // Spec 082: unpaid account rows up to `to` (no lower bound), scalars only, date descending.
  findUnpaidAccountRows(owners: OwnerAccess[], to: string): Promise<UnpaidAccountRow[]>;
  // Default source ACCOUNT: account rows only, without the invoice payment transactions.
  findTransactions(
    owners: OwnerAccess[],
    source?: TransactionSource,
    filter?: TransactionQuery,
  ): Promise<TransactionEntity[]>;
  // Spec 046: grouped sums for the dashboard (system categories that only move money are left out).
  sumDashboardRows(query: DashboardSumsQuery): Promise<DashboardSum[]>;
  // Spec 091: the stored net of every (card, invoice month), read from the totals table.
  findInvoiceTotals(creditCardIds: string[]): Promise<CardInvoiceTotal[]>;
  updateTransaction(params: UpdateTransactionRepositoryParams): Promise<TransactionEntity>;
};

// Account rows are bounded by `from`/`to` (their date); card rows by `invoiceRefs`, which the use case picks by
// the date each invoice counts on. With `byTag` every row repeats once per tag (`tagId` null = no tag), else `tagId` is always null.
interface CardInvoiceRef {
  creditCardId: string;
  invoiceMonth: string;
}
interface DuplicateCandidate {
  accountId: null | string;
  creditCardId: null | string;
  // `YYYY-MM-DD`
  date: string;
  description: string;
  type: TransactionType;
  value: number;
}
interface DuplicateQuery {
  from: string;
  owner: OwnerAccess;
  to: string;
}
type TransactionScalars = { category: Pick<TransactionCategorySummary, 'systemKey'> } & Pick<
  TransactionEntity,
  | 'accountId'
  | 'amountEstimated'
  | 'categoryId'
  | 'creditCardId'
  | 'currency'
  | 'date'
  | 'externalLock'
  | 'id'
  | 'installmentNumber'
  | 'installmentPlanId'
  | 'invoiceMonth'
  | 'local'
  | 'occurrenceNumber'
  | 'owner'
  | 'ownerId'
  | 'paid'
  | 'projected'
  | 'recurrenceId'
  | 'splitId'
  | 'stockPurchaseId'
  | 'type'
>;
interface UnpaidAccountRow {
  accountId: null | string;
  categoryId: string;
  currency: CurrencyCode;
  // `YYYY-MM-DD`
  date: string;
  description: string;
  id: string;
  occurrenceNumber: null | number;
  owner: OwnerType;
  ownerId: string;
  recurrenceId: null | string;
  // Spec 119: the part of a split; `splitDescription` is the header's.
  splitDescription: null | string;
  splitId: null | string;
  type: TransactionType;
  value: number;
}
// A row matches when its account OR card is in the lists; with neither list every row of the owners matches.
interface CardInvoicePurchaseCount extends CardInvoiceRef {
  count: number;
}
interface CardInvoiceTotal extends CardInvoiceRef {
  // NET: purchases minus credits.
  amount: number;
  earlyPaid: number;
  // Spec 096: projected rows of the invoice, apart from the effective amount.
  projectedAmount: number;
  projectedCount: number;
}
interface DashboardSum {
  amount: number;
  categoryId: string;
  count: number;
  creditCardId: null | string;
  // `YYYY-MM-DD` of account rows, null for card rows.
  date: null | string;
  invoiceMonth: null | string;
  // Account rows only.
  paid: boolean | null;
  // Spec 096: a projected card purchase; it never counts as realized.
  projected: boolean;
  tagId: null | string;
  type: TransactionType;
}
interface DashboardSumsQuery {
  accountIds?: string[];
  // Spec 059: an amount-like `q` also matches rows whose absolute value (cents) is in the range.
  amountRange?: { maxCents: number; minCents: number };
  byTag: boolean;
  categoryIds?: string[];
  creditCardIds?: string[];
  currency: CurrencyCode;
  from: string;
  // The invoices whose card rows count; none → no card rows.
  invoiceRefs: CardInvoiceRef[];
  owners: OwnerAccess[];
  // Case and accent insensitive match on the description and notes (plus the two fields around it).
  q?: string;
  // Spec 059: categories whose name (or an ancestor's) matches `q`.
  searchCategoryIds?: string[];
  source?: TransactionSource;
  tagIds?: string[];
  to: string;
}
interface ExportQuery {
  accountIds?: string[];
  creditCardIds?: string[];
  from: string;
  owners: OwnerAccess[];
  to: string;
  tripId?: string;
}
// Spec 045: `from`/`to` bound the date of ACCOUNT rows; CARD rows are bounded by `invoiceRefs` (list-date rule).
interface CreateTransactionRepositoryParams {
  accountId?: string;
  // Spec 145: the row is created estimated with its local-currency data.
  categoryId: string;
  creditCardId?: string;
  currency: CurrencyCode;
  date: string;
  description: string;
  // Spec 165 FR 6: the "To record" item this create records (marks RECORDED in the same transaction).
  financingId?: string;
  inboxItemId?: string;
  invoiceMonth?: string;
  local?: LocalAmount;
  notes?: null | string;
  owner: OwnerType;
  ownerId: string;
  // Account rows only; omitted for card rows.
  paid?: boolean;
  // Spec 096: a card expense not charged yet.
  projected?: boolean;
  // Spec 165: the user who recorded the inbox item.
  recordedBy?: string;
  // Spec 043: tag names, resolved (or created) in the owner inside the write.
  tags?: string[];
  // Spec 151: the booking of that trip it pays.
  tripBookingId?: string;
  // Spec 144: the trip the new row belongs to.
  tripId?: string;
  type: TransactionType;
  value: number;
}
interface ProjectedPurchase {
  // `YYYY-MM-DD`
  date: string;
  description: string;
  id: string;
  recurrenceId: null | string;
  value: number;
}
interface TransactionQuery {
  accountIds?: string[];
  categoryIds?: string[];
  creditCardIds?: string[];
  // Spec 103: rows in this currency only.
  currency?: CurrencyCode;
  // Spec 078: rows strictly after this position, at most `limit + 1` of them (the extra one tells a next page exists).
  cursor?: { createdAt: Date; date: Date; id: string; splitId?: null | string };
  from?: string;
  invoiceMonth?: string;
  invoiceRefs?: CardInvoiceRef[];
  // Spec 098: only the rows of a transfer.
  kind?: 'TRANSFER';
  limit?: number;
  // Account rows only: card rows derive it from their invoice.
  paid?: boolean;
  // Spec 096: only projected (true) or only effective (false) rows.
  projected?: boolean;
  // Spec 084: the text search, applied in SQL before the page is cut.
  search?: SearchTerms;
  tagIds?: string[];
  to?: string;
  tripId?: string;
}
interface UpdateTransactionRepositoryParams {
  accountId?: null | string;
  // Spec 145: `false` confirms the real BRL amount of an estimated row.
  amountEstimated?: boolean;
  // Spec 145: new original amount and/or rate of an estimated row (the source becomes MANUAL when the rate changes).
  categoryId?: string;
  creditCardId?: null | string;
  date?: string;
  description?: string;
  id: string;
  invoiceMonth?: null | string;
  // Spec 163: the IOF embedded in the confirmed value.
  iofAmount?: number;
  local?: { fxRate?: string; originalAmount?: number };
  notes?: null | string;
  owner?: OwnerType;
  ownerId?: string;
  // true/false on account rows, null when the row moves to a card.
  paid?: boolean | null;
  // Spec 096: `false` confirms a projected card purchase.
  projected?: boolean;
  // `undefined` leaves the tags untouched, `[]` removes them all.
  tags?: string[];
  type?: TransactionType;
  value?: number;
}

export {
  CardInvoicePurchaseCount,
  CardInvoiceRef,
  CardInvoiceTotal,
  CreateTransactionRepositoryParams,
  DashboardSum,
  DashboardSumsQuery,
  DuplicateCandidate,
  DuplicateQuery,
  ExportQuery,
  ProjectedPurchase,
  TransactionQuery,
  TransactionScalars,
  UnpaidAccountRow,
  UpdateTransactionRepositoryParams,
};
