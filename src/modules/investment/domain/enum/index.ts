export enum InvestmentAssetClass {
  BR_REIT = 'BR_REIT',
  BR_STOCK = 'BR_STOCK',
  FIXED_INCOME = 'FIXED_INCOME',
  FOREIGN_STOCK = 'FOREIGN_STOCK',
  PRIVATE = 'PRIVATE',
}
// Spec 170: where the sector of an asset came from.
export enum InvestmentAssetStatus {
  ACTIVE = 'ACTIVE',
  ARCHIVED = 'ARCHIVED',
}
export enum InvestmentCorporateEventType {
  BONUS = 'BONUS',
  REVERSE_SPLIT = 'REVERSE_SPLIT',
  SPLIT = 'SPLIT',
}
export enum InvestmentFeeKind {
  BROKERAGE = 'BROKERAGE',
  EXCHANGE_FEES = 'EXCHANGE_FEES',
  FX_IOF = 'FX_IOF',
  INCOME_TAX = 'INCOME_TAX',
  IOF = 'IOF',
  OTHER = 'OTHER',
}
export enum InvestmentIncomeType {
  DIVIDEND = 'DIVIDEND',
  INTEREST = 'INTEREST',
  JCP = 'JCP',
  OTHER = 'OTHER',
  YIELD = 'YIELD',
}
export enum InvestmentSectorSource {
  AUTO = 'AUTO',
  MANUAL = 'MANUAL',
}
// Spec 115: why a series stopped producing occurrences.
export enum IncomeSeriesEndReason {
  END_DATE = 'END_DATE',
  MANUAL = 'MANUAL',
  POSITION_ZERO = 'POSITION_ZERO',
  SPLIT = 'SPLIT',
}
// Spec 114/115: the base unit of a series rule, mirrored from finance (modules never import each other).
export enum IncomeSeriesUnit {
  DAY = 'DAY',
  MONTH = 'MONTH',
  WEEK = 'WEEK',
  YEAR = 'YEAR',
}
export enum InvestmentOperationType {
  BONUS = 'BONUS',
  BUY = 'BUY',
  CONVERSION_IN = 'CONVERSION_IN',
  CONVERSION_OUT = 'CONVERSION_OUT',
  REVERSE_SPLIT = 'REVERSE_SPLIT',
  SELL = 'SELL',
  SPLIT = 'SPLIT',
}
export enum InvestmentSuggestionStatus {
  APPROVED = 'APPROVED',
  DISMISSED = 'DISMISSED',
  PENDING = 'PENDING',
  REJECTED = 'REJECTED',
}
export enum InvestmentValuationSource {
  MANUAL = 'MANUAL',
}

// Classes whose ticker is required (spec 102 FR 3).
export const TICKER_REQUIRED_CLASSES: InvestmentAssetClass[] = [
  InvestmentAssetClass.BR_REIT,
  InvestmentAssetClass.BR_STOCK,
  InvestmentAssetClass.FOREIGN_STOCK,
];
export enum InvestmentFixedIncomeLiquidity {
  AT_MATURITY = 'AT_MATURITY',
  DAILY = 'DAILY',
  GRACE_PERIOD = 'GRACE_PERIOD',
}
export enum InvestmentFixedIncomeProduct {
  CDB = 'CDB',
  CRA = 'CRA',
  CRI = 'CRI',
  DEBENTURE = 'DEBENTURE',
  INCENTIVIZED_DEBENTURE = 'INCENTIVIZED_DEBENTURE',
  LCA = 'LCA',
  LCI = 'LCI',
  OTHER = 'OTHER',
  TREASURY = 'TREASURY',
}
export enum InvestmentFixedIncomeRateMode {
  CDI_PERCENT = 'CDI_PERCENT',
  IPCA_PLUS = 'IPCA_PLUS',
  PREFIXED = 'PREFIXED',
}
export enum InvestmentFixedIncomeRedemptionKind {
  PARTIAL = 'PARTIAL',
  TOTAL = 'TOTAL',
}

// Spec 108 FR 1: operations that change the position without moving money.
export function isEventType(type: InvestmentOperationType): boolean {
  return (
    type === InvestmentOperationType.SPLIT ||
    type === InvestmentOperationType.REVERSE_SPLIT ||
    type === InvestmentOperationType.BONUS
  );
}

// Spec 112 FR 8: the two operations of a conversion, one on each asset.
export enum AnalysisAnswer {
  NO = 'NO',
  UNKNOWN = 'UNKNOWN',
  YES = 'YES',
}
export * from './MarketIndex';
export enum AnalysisGroupKind {
  ELIMINATORY = 'ELIMINATORY',
  WEIGHTED = 'WEIGHTED',
}

export function isConversionType(type: InvestmentOperationType): boolean {
  return (
    type === InvestmentOperationType.CONVERSION_OUT ||
    type === InvestmentOperationType.CONVERSION_IN
  );
}
