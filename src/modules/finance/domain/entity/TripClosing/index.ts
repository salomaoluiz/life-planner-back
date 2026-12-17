import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 163: the finance side of the trip closing (confirm estimates, group them by invoice, list unpaid rows).
export const CONFIRM_ITEM_ERROR_CODES = [
  'ARCHIVED_FAMILY',
  'FORBIDDEN_ROW',
  'INVOICE_PAID',
  'NOT_ESTIMATED',
  'NOT_FOUND',
  'NO_ORIGINAL_AMOUNT',
  'VALUE_NOT_POSITIVE',
] as const;
export interface ConfirmedAmount {
  id: string;
  iofAmount: null | number;
  value: number;
}
export type ConfirmItemErrorCode = (typeof CONFIRM_ITEM_ERROR_CODES)[number];
// What the use case needs to validate one item before the write.
export interface ConfirmRow {
  amountEstimated: boolean;
  id: string;
  invoiceMonth: null | string;
  originalAmount: null | number;
  originalCurrency: null | string;
  owner: OwnerType;
  ownerId: string;
}
// `value` is the new BRL value (with the IOF); an `accept` item keeps the stored value and has no IOF.
export interface ConfirmWrite {
  accept: boolean;
  id: string;
  iofAmount: null | number;
  value: number;
}
export interface EstimatedRow {
  accountId: null | string;
  accountName: null | string;
  card: {
    closingDay: number;
    createdAt: Date;
    currency: string;
    dueDay: number;
    id: string;
    limit: number;
    paymentDay: null | number;
    title: string;
  } | null;
  date: string;
  description: string;
  fxRate: null | string;
  id: string;
  invoiceMonth: null | string;
  invoicePaid: boolean;
  originalAmount: null | number;
  originalCurrency: null | string;
  owner: OwnerType;
  ownerId: string;
  // The user that owns a personal row (for the "only they confirm" line); null for a family row.
  userId: null | string;
  value: number;
}
export interface UnpaidTripRow {
  date: string;
  description: string;
  id: string;
  value: number;
}

// Spec 163 FR 24: estimated trip rows on a card invoice, grouped by trip, card and invoice month for the push notices.
export interface EstimatedInvoiceNotice {
  cardTitle: string;
  closingDay: number;
  count: number;
  creditCardId: string;
  dueDay: number;
  invoiceMonth: string;
  // Who is told: the owner of personal rows, or the unmuted member travelers of the trip for family rows.
  recipientIds: string[];
  tripId: string;
  tripName: string;
}
