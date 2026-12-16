import { SystemCategoryKey, TransactionType } from '@finance/domain/enum';
import { LocalAmount } from '@finance/domain/service/LocalAmount';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 144: the five tables a trip can be linked to. A group moves as a whole.
export enum TripGroupType {
  INSTALLMENT_PLAN = 'INSTALLMENT_PLAN',
  RECURRENCE = 'RECURRENCE',
  SINGLE = 'SINGLE',
  SPLIT = 'SPLIT',
  TRANSFER = 'TRANSFER',
}
export enum TripLinkRefusal {
  ALREADY_IN_TRIP = 'ALREADY_IN_TRIP',
  EXTERNALLY_LOCKED = 'EXTERNALLY_LOCKED',
  OTHER_BOOKING = 'OTHER_BOOKING',
  OWNER_NOT_ALLOWED = 'OWNER_NOT_ALLOWED',
  STOCK_PURCHASE = 'STOCK_PURCHASE',
  SYSTEM_ROW = 'SYSTEM_ROW',
  TRANSFER = 'TRANSFER',
}
export enum TripUnlinkScope {
  ALL = 'ALL',
  ONLY_THIS = 'ONLY_THIS',
  THIS_AND_NEXT = 'THIS_AND_NEXT',
}

export interface TripGroupRef {
  groupId: string;
  groupType: TripGroupType;
}
// What the link rules need to know about one group (read before writing).
export interface TripGroupInfo extends TripGroupRef {
  // Spec 151: the booking the group already pays.
  bookingId: null | string;
  externallyLocked: boolean;
  owner: OwnerType;
  ownerId: string;
  stockPurchase: boolean;
  // A system row that finance flows own (invoice payment, adjustment...); transfer sides and split adjustments are fine.
  systemRow: boolean;
  tripId: null | string;
}
// A stored row of a linked trip, as the expenses list and the totals read it.
export interface TripCurrencyTotal {
  currency: string;
  planned: number;
  spent: number;
}
// Spec 162 FR 12, 14, 15: rows on a wallet of the trip count at the wallet's average cost, and the fee row of a
// purchase transfer leaves the trip totals (it is already inside the average cost).
export interface TripWalletValuation {
  purchaseTransferIds: string[];
  walletRates: Record<string, string>;
}
// Spec 145 rule 22: the BRL totals of the trip beside the per-currency tiles.
export interface TripApproxTotals {
  approxBrl: number;
  approxMissing: number;
  estimatedBrl: number;
  estimatedCount: number;
}
export interface TripExpenseItem {
  // Spec 151: the booking the item pays.
  bookingId?: string;
  categoryId: string;
  currency: string;
  date: string;
  description: string;
  // Spec 145: the BRL value is an estimate (the row carries the amount typed in the trip currency).
  estimated?: true;
  groupId: string;
  groupType: TripGroupType;
  id: string;
  installment?: { count: number; number: number };
  kind: 'EXPENSE' | 'INCOME' | 'TRANSFER';
  occurrence?: { number: number };
  original?: { amount: number; currency: string; fxRate: string };
  outsideTotal?: boolean;
  owner: OwnerType;
  ownerId: string;
  projected?: boolean;
  sourceName?: string;
  value: number;
}
export interface TripLinkCandidate {
  currency: string;
  date: string;
  description: string;
  frequency?: { interval: number; unit: string };
  groupId: string;
  groupType: TripGroupType;
  installmentCount?: number;
  owner: OwnerType;
  ownerId: string;
  projected?: boolean;
  sourceName?: string;
  value: number;
}
export interface TripRow {
  // Spec 162 FR 12: the account the row sits on (null on card rows).
  accountId: null | string;
  accountName: null | string;
  amountEstimated: boolean;
  // Spec 151: the booking the row pays, and what the paid / scheduled rule needs.
  bookingId: null | string;
  cardTitle: null | string;
  categoryIcon: string;
  categoryIconColor: string;
  categoryId: string;
  categoryName: string;
  createdAt: Date;
  creditCardId: null | string;
  currency: string;
  date: string;
  description: string;
  id: string;
  installmentCount: null | number;
  installmentNumber: null | number;
  installmentPlanId: null | string;
  local: LocalAmount | null;
  occurrenceNumber: null | number;
  owner: OwnerType;
  ownerId: string;
  paid: boolean | null;
  projected: boolean;
  recurrenceId: null | string;
  splitDescription: null | string;
  splitId: null | string;
  systemKey: null | SystemCategoryKey;
  transferDescription: null | string;
  transferId: null | string;
  type: TransactionType;
  value: number;
}

// Spec 146: what the budget reads of a trip, summed per category in BRL cents (estimated rows included). `system` rows
// (transfer fee, split adjustment...) belong to no budget line.
export interface TripBudgetDatedSum {
  categoryId: null | string;
  date: string;
  spent: number;
  system: boolean;
}
// Spec 148: one effective row in BRL cents (expense positive, income negative) with its original amount and payer.
export interface TripBudgetRows {
  approxMissing: number;
  // Spec 147: effective (not planned) amounts per category and day, only when asked for.
  dated?: TripBudgetDatedSum[];
  // Spec 148: every effective row, only when asked for.
  detail?: TripDetailRow[];
  sums: TripBudgetRowSum[];
}
export interface TripBudgetRowSum {
  categoryId: null | string;
  estimated: number;
  planned: number;
  spent: number;
  system: boolean;
}
export interface TripDetailRow {
  brl: number;
  categoryId: null | string;
  currency: string;
  date: string;
  original: number;
  owner: OwnerType;
  ownerId: string;
  system: boolean;
}
