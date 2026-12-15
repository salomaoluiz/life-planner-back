import { SystemCategoryKey } from '@finance/domain/enum';

// Fixed ids seeded by the migration `account_balance_from_transactions`: system categories are
// created by migration only, so the ids are known here and no lookup is needed to recognise one.
export const SYSTEM_CATEGORY_IDS: Record<SystemCategoryKey, string> = {
  [SystemCategoryKey.BALANCE_ADJUSTMENT]: '00000000-0000-4000-8000-000000000001',
  [SystemCategoryKey.CARD_EARLY_PAYMENT]: '00000000-0000-4000-8000-000000000005',
  [SystemCategoryKey.CARD_REFUND]: '00000000-0000-4000-8000-000000000004',
  [SystemCategoryKey.INSTALLMENT_PREPAYMENT_DISCOUNT]: '00000000-0000-4000-8000-000000000003',
  [SystemCategoryKey.INVESTMENT_CONTRIBUTION]: '00000000-0000-4000-8000-000000000009',
  [SystemCategoryKey.INVESTMENT_REDEMPTION]: '00000000-0000-4000-8000-00000000000a',
  [SystemCategoryKey.INVOICE_PAYMENT]: '00000000-0000-4000-8000-000000000002',
  [SystemCategoryKey.SPLIT_ADJUSTMENT]: '00000000-0000-4000-8000-00000000000b',
  [SystemCategoryKey.TRANSFER_FEE]: '00000000-0000-4000-8000-000000000008',
  [SystemCategoryKey.TRANSFER_IN]: '00000000-0000-4000-8000-000000000007',
  [SystemCategoryKey.TRANSFER_OUT]: '00000000-0000-4000-8000-000000000006',
  [SystemCategoryKey.TRIP_SETTLEMENT_IN]: '00000000-0000-4000-8000-00000000000c',
  [SystemCategoryKey.TRIP_SETTLEMENT_OUT]: '00000000-0000-4000-8000-00000000000d',
};

// The only INCOME categories a card row may have (spec 032 FR 3).
export const CARD_CREDIT_KEYS: SystemCategoryKey[] = [
  SystemCategoryKey.INSTALLMENT_PREPAYMENT_DISCOUNT,
  SystemCategoryKey.CARD_REFUND,
  SystemCategoryKey.CARD_EARLY_PAYMENT,
];

export function isCardCreditCategoryId(id: string): boolean {
  return CARD_CREDIT_KEYS.some((key) => SYSTEM_CATEGORY_IDS[key] === id);
}

// Stored description of every balance adjustment; the app shows a translated label from the key.
export const BALANCE_ADJUSTMENT_DESCRIPTION = 'Balance adjustment';

export function isSystemCategoryId(id: string): boolean {
  return Object.values(SYSTEM_CATEGORY_IDS).includes(id);
}

// Stored description of every invoice payment transaction; the app shows a translated label from the key.
export const INVOICE_PAYMENT_DESCRIPTION = 'Invoice payment';

// Spec 098: the out and in rows of a transfer stay out of the income/expense totals; the fee counts.
export function isTransferCategoryId(id: string): boolean {
  return (
    isTransferExcludedFromTotals(id) || id === SYSTEM_CATEGORY_IDS[SystemCategoryKey.TRANSFER_FEE]
  );
}
export function isTransferExcludedFromTotals(id: string): boolean {
  return (
    id === SYSTEM_CATEGORY_IDS[SystemCategoryKey.TRANSFER_OUT] ||
    id === SYSTEM_CATEGORY_IDS[SystemCategoryKey.TRANSFER_IN]
  );
}

// Spec 098: transfer rows change only through the transfer (PATCH/DELETE /transactions/:id answers 422).
export const TRANSFER_KEYS: SystemCategoryKey[] = [
  SystemCategoryKey.TRANSFER_OUT,
  SystemCategoryKey.TRANSFER_IN,
  SystemCategoryKey.TRANSFER_FEE,
];

// The summary of the TRANSFER_IN category (seeded by the migration) for the projected in side of a series.
export const TRANSFER_IN_SUMMARY = {
  excludeFromTotals: true,
  icon: 'bank-transfer-in',
  iconColor: '#5A6273',
  id: SYSTEM_CATEGORY_IDS[SystemCategoryKey.TRANSFER_IN],
  name: 'Transfer in',
  systemKey: SystemCategoryKey.TRANSFER_IN,
};

export const TRANSFER_ROW_USE_TRANSFER = 'TRANSFER_ROW_USE_TRANSFER';

// Spec 102: the rows of an investment operation change only through the operation (PATCH/DELETE answers 422).
export const INVESTMENT_KEYS: SystemCategoryKey[] = [
  SystemCategoryKey.INVESTMENT_CONTRIBUTION,
  SystemCategoryKey.INVESTMENT_REDEMPTION,
];

export function isInvestmentCategoryId(id: string): boolean {
  return INVESTMENT_KEYS.some((key) => SYSTEM_CATEGORY_IDS[key] === id);
}

// Spec 107 FR 16: a row with `external_lock` changes only through the module that owns it.
export const EXTERNALLY_LOCKED_CODE = 'EXTERNALLY_LOCKED';
export const EXTERNALLY_LOCKED_MESSAGE = 'Edit this transaction through its investment income';

export const INVESTMENT_ROW_USE_OPERATION =
  'Edit this transaction through its investment operation';

// Spec 119: the "Desconto/ajuste" part of a split may hold a negative value (discount) or a positive one (extra charge).
export function isSplitAdjustmentCategoryId(id: string): boolean {
  return id === SYSTEM_CATEGORY_IDS[SystemCategoryKey.SPLIT_ADJUSTMENT];
}

export const SPLIT_ROW_USE_SPLIT = 'SPLIT_ROW_USE_SPLIT';
// Spec 120 FR 40: a split or transaction created by a stock purchase changes only through the purchase.
export const SPLIT_FROM_STOCK_PURCHASE = 'SPLIT_FROM_STOCK_PURCHASE';
export const TRANSACTION_FROM_STOCK_PURCHASE = 'TRANSACTION_FROM_STOCK_PURCHASE';

// Spec 160: the rows of a trip settlement stay out of every total and change only through the trip.
export function isTripSettlementCategoryId(id: string): boolean {
  return (
    id === SYSTEM_CATEGORY_IDS[SystemCategoryKey.TRIP_SETTLEMENT_IN] ||
    id === SYSTEM_CATEGORY_IDS[SystemCategoryKey.TRIP_SETTLEMENT_OUT]
  );
}
