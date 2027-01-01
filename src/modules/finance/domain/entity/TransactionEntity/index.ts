import { TagRef } from '@finance/domain/entity/TagEntity';
import {
  InvoicePaymentMethod,
  SystemCategoryKey,
  TransactionExternalLock,
  TransactionType,
} from '@finance/domain/enum';
import { CurrencyCode, DEFAULT_CURRENCY } from '@finance/domain/enum/Currency';
import { LocalAmount } from '@finance/domain/service/LocalAmount';
import { RecurrenceFrequency } from '@finance/domain/service/RecurrenceInterval';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface TransactionAccountSummary {
  icon: string;
  id: string;
  name: string;
}
export interface TransactionCardSummary {
  color: string;
  id: string;
  lastDigits?: string;
  title: string;
}
export interface TransactionCategorySummary {
  // Balance adjustments (and later system categories) are skipped by income/expense totals.
  excludeFromTotals: boolean;
  icon: string;
  iconColor: string;
  id: string;
  name: string;
  // Set only for system categories.
  systemKey: null | SystemCategoryKey;
}

// The early payment (card row) an account debit row belongs to (spec 032 FR 35).
export interface TransactionEarlyPaymentSummary {
  creditCardId: string;
  id: string;
  invoiceMonth: string;
}

interface ITransactionEntity {
  account: null | TransactionAccountSummary;
  accountId: null | string;
  // Spec 145: the BRL `value` is an estimate until confirmed with the real amount.
  amountEstimated?: boolean;
  category: TransactionCategorySummary;
  categoryId: string;
  createdAt: Date;
  creditCard: null | TransactionCardSummary;
  creditCardId: null | string;
  currency?: CurrencyCode;
  date: string;
  description: string;
  earlyPayment?: null | TransactionEarlyPaymentSummary;
  id: string;
  // Spec 163: the IOF embedded in `value` of a confirmed estimate (BRL cents), null when not stored.
  iofAmount?: null | number;
  notes?: null | string;
  // Total installments of the plan (join), the number of this row and the plan id; all null outside a plan.
  installmentCount: null | number;
  installmentNumber: null | number;
  installmentPlanId: null | string;
  // `YYYY-MM` of the invoice a card purchase belongs to; null for account rows.
  invoiceMonth: null | string;
  // Spec 145: the amount typed in the trip's destination currency and the rate used.
  local?: LocalAmount | null;
  // Series position, total of the series (null without end date), series id and frequency (spec 034); all null outside a series.
  occurrenceCount?: null | number;
  occurrenceNumber?: null | number;
  owner: OwnerType;
  ownerId: string;
  // Stored for account rows; derived from the invoice for card rows (spec 033).
  paid?: boolean;
  // Card credits (spec 032); all null/omitted on ordinary rows.
  paidFromAccountId?: null | string;
  paidFromAccountName?: null | string;
  paidFromTransactionId?: null | string;
  paymentMethod?: InvoicePaymentMethod | null;
  prepaymentId?: null | string;
  // Spec 096: a card EXPENSE not charged yet.
  projected?: boolean;
  recurrenceFrequency?: null | RecurrenceFrequency;
  recurrenceId?: null | string;
  refundedName?: null | string;
  refundedPlanId?: null | string;
  refundedTransactionId?: null | string;
  // Spec 107: set on the rows managed by another module.
  externalLock?: null | TransactionExternalLock;
  stockPurchaseId?: null | string;
  // Spec 043: the tags of the row, in the stored order.
  tags?: TagRef[];
  // Spec 119: set on the parts of a split; `descriptionInherited` when the row stores the header description.
  descriptionInherited?: boolean;
  splitId?: null | string;
  // 0-based order of the part inside its split.
  splitPosition?: null | number;
  // Spec 098: set on the out, in and fee rows of a transfer.
  transferId?: null | string;
  // Spec 144: the trip the row belongs to (opaque id).
  financingId?: null | string;
  // Spec 187: the routine (and optional task) the row is linked to.
  routineId?: null | string;
  // Spec 188: the row belongs to a series a routine task drives.
  routineManaged?: boolean;
  routineTaskId?: null | string;
  tripId?: null | string;
  // Set by the export read only.
  tripName?: null | string;
  type: TransactionType;
  updatedAt: Date;
  value: number;
}

class TransactionEntity {
  account: null | TransactionAccountSummary;
  accountId: null | string;
  amountEstimated: boolean;
  category: TransactionCategorySummary;
  categoryId: string;
  createdAt: Date;
  creditCard: null | TransactionCardSummary;
  creditCardId: null | string;
  currency: CurrencyCode;
  // Calendar date `YYYY-MM-DD` (no time, no timezone).
  date: string;
  description: string;
  iofAmount: null | number;
  notes: null | string;
  // Set on the INVOICE_PAYMENT debit row of an early payment.
  earlyPayment: null | TransactionEarlyPaymentSummary;
  id: string;
  installmentCount: null | number;
  installmentNumber: null | number;
  installmentPlanId: null | string;
  // `YYYY-MM` of the invoice a card purchase belongs to; null for account rows.
  invoiceMonth: null | string;
  local: LocalAmount | null;
  // Position in the recurring series and the series total (null without an end date or outside a series).
  occurrenceCount: null | number;
  occurrenceNumber: null | number;
  owner: OwnerType;
  ownerId: string;
  // Account rows: the stored status. Card rows: whether the invoice is paid (set by ResolveCardRowsPaidUseCase).
  paid: boolean;
  // Account of the debit row an early payment created, and its name.
  paidFromAccountId: null | string;
  paidFromAccountName: null | string;
  // The INVOICE_PAYMENT account row of an early payment paid from an account.
  paidFromTransactionId: null | string;
  paymentMethod: InvoicePaymentMethod | null;
  // Set on installments moved by a prepayment and on its discount row.
  prepaymentId: null | string;
  projected: boolean;
  recurrenceFrequency: null | RecurrenceFrequency;
  recurrenceId: null | string;
  // Description of the refunded purchase or plan.
  descriptionInherited: boolean;
  externalLock: null | TransactionExternalLock;
  financingId: null | string;
  refundedName: null | string;
  refundedPlanId: null | string;
  refundedTransactionId: null | string;
  routineId: null | string;
  routineManaged: boolean;
  routineTaskId: null | string;
  splitId: null | string;
  splitPosition: null | number;
  stockPurchaseId: null | string;
  tags: TagRef[];
  transferId: null | string;
  tripId: null | string;
  tripName: null | string;
  type: TransactionType;
  updatedAt: Date;
  // Integer cents, always > 0; the sign comes from `type`.
  value: number;

  constructor(params: ITransactionEntity) {
    this.account = params.account;
    this.accountId = params.accountId;
    this.amountEstimated = params.amountEstimated ?? false;
    this.iofAmount = params.iofAmount ?? null;
    this.category = params.category;
    this.categoryId = params.categoryId;
    this.createdAt = params.createdAt;
    this.creditCard = params.creditCard;
    this.creditCardId = params.creditCardId;
    this.currency = params.currency ?? DEFAULT_CURRENCY;
    this.date = params.date;
    this.description = params.description;
    this.notes = params.notes ?? null;
    this.earlyPayment = params.earlyPayment ?? null;
    this.id = params.id;
    this.installmentCount = params.installmentCount;
    this.installmentNumber = params.installmentNumber;
    this.installmentPlanId = params.installmentPlanId;
    this.invoiceMonth = params.invoiceMonth;
    this.local = params.local ?? null;
    this.occurrenceCount = params.occurrenceCount ?? null;
    this.occurrenceNumber = params.occurrenceNumber ?? null;
    this.owner = params.owner;
    this.ownerId = params.ownerId;
    this.paid = params.paid ?? false;
    this.paidFromAccountId = params.paidFromAccountId ?? null;
    this.paidFromAccountName = params.paidFromAccountName ?? null;
    this.paidFromTransactionId = params.paidFromTransactionId ?? null;
    this.paymentMethod = params.paymentMethod ?? null;
    this.prepaymentId = params.prepaymentId ?? null;
    this.projected = params.projected ?? false;
    this.recurrenceFrequency = params.recurrenceFrequency ?? null;
    this.recurrenceId = params.recurrenceId ?? null;
    this.refundedName = params.refundedName ?? null;
    this.refundedPlanId = params.refundedPlanId ?? null;
    this.refundedTransactionId = params.refundedTransactionId ?? null;
    this.externalLock = params.externalLock ?? null;
    this.stockPurchaseId = params.stockPurchaseId ?? null;
    this.tags = params.tags ?? [];
    this.splitId = params.splitId ?? null;
    this.splitPosition = params.splitPosition ?? null;
    this.descriptionInherited = params.descriptionInherited ?? false;
    this.transferId = params.transferId ?? null;
    this.financingId = params.financingId ?? null;
    this.routineId = params.routineId ?? null;
    this.routineManaged = params.routineManaged ?? false;
    this.routineTaskId = params.routineTaskId ?? null;
    this.tripId = params.tripId ?? null;
    this.tripName = params.tripName ?? null;
    this.type = params.type;
    this.updatedAt = params.updatedAt;
    this.value = params.value;
  }
}

export default TransactionEntity;
