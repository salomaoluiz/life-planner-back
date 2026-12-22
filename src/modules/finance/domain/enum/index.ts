export enum AccountStatus {
  ACTIVE = 'ACTIVE',
  ARCHIVED = 'ARCHIVED',
}
export enum AccountType {
  BROKERAGE = 'BROKERAGE',
  CASH = 'CASH',
  CHECKING = 'CHECKING',
  OTHER = 'OTHER',
  SAVINGS = 'SAVINGS',
}
export enum CreditCardBrand {
  AMEX = 'AMEX',
  ELO = 'ELO',
  MASTERCARD = 'MASTERCARD',
  OTHER = 'OTHER',
  VISA = 'VISA',
}
export enum FinanceInboxKind {
  // Spec 168: a GOAL item whose first source is an investment asset (a BUY with a linked finance row).
  CONTRIBUTION = 'CONTRIBUTION',
  EXPENSE = 'EXPENSE',
  INCOME = 'INCOME',
  // Spec 168: a GOAL item whose first source is an account (a transfer into it).
  TRANSFER = 'TRANSFER',
}
export enum FinanceInboxSource {
  API = 'API',
  FINANCING = 'FINANCING',
  GOAL = 'GOAL',
  REINVESTMENT = 'REINVESTMENT',
}
export enum FinanceInboxStatus {
  DISCARDED = 'DISCARDED',
  OPEN = 'OPEN',
  RECORDED = 'RECORDED',
}
export enum InstallmentEditScope {
  ONLY_THIS = 'ONLY_THIS',
  THIS_AND_NEXT = 'THIS_AND_NEXT',
}
export enum InvoicePaymentMethod {
  ACCOUNT = 'ACCOUNT',
  EXTERNAL = 'EXTERNAL',
}
export enum InvoiceStatus {
  CLOSED = 'CLOSED',
  OPEN = 'OPEN',
  PAID = 'PAID',
}
export enum RecurrenceStatus {
  ACTIVE = 'ACTIVE',
  ENDED = 'ENDED',
}
// Spec 114: the base unit of a series rule (`frequency.unit`), stepped every `frequency.interval` units.
export enum RecurrenceUnit {
  DAY = 'DAY',
  MONTH = 'MONTH',
  WEEK = 'WEEK',
  YEAR = 'YEAR',
}
// Spec 107: the module that manages a row; finance never edits or deletes it directly.
export enum SystemCategoryKey {
  BALANCE_ADJUSTMENT = 'BALANCE_ADJUSTMENT',
  CARD_EARLY_PAYMENT = 'CARD_EARLY_PAYMENT',
  CARD_REFUND = 'CARD_REFUND',
  INSTALLMENT_PREPAYMENT_DISCOUNT = 'INSTALLMENT_PREPAYMENT_DISCOUNT',
  INVESTMENT_CONTRIBUTION = 'INVESTMENT_CONTRIBUTION',
  INVESTMENT_REDEMPTION = 'INVESTMENT_REDEMPTION',
  INVOICE_PAYMENT = 'INVOICE_PAYMENT',
  SPLIT_ADJUSTMENT = 'SPLIT_ADJUSTMENT',
  TRANSFER_FEE = 'TRANSFER_FEE',
  TRANSFER_IN = 'TRANSFER_IN',
  TRANSFER_OUT = 'TRANSFER_OUT',
  TRIP_SETTLEMENT_IN = 'TRIP_SETTLEMENT_IN',
  TRIP_SETTLEMENT_OUT = 'TRIP_SETTLEMENT_OUT',
}
export enum TransactionExternalLock {
  INVESTMENT = 'INVESTMENT',
  TRIP_SETTLEMENT = 'TRIP_SETTLEMENT',
}
export enum TransactionSource {
  ACCOUNT = 'ACCOUNT',
  CARD = 'CARD',
}
export enum TransactionType {
  EXPENSE = 'EXPENSE',
  INCOME = 'INCOME',
}
