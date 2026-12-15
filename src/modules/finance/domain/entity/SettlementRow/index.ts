import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 160: IN = the household receives (income), OUT = the household pays (expense).
export enum SettlementDirection {
  IN = 'IN',
  OUT = 'OUT',
}
export enum SettlementLinkRefusal {
  ALREADY_SETTLEMENT = 'ALREADY_SETTLEMENT',
  CURRENCY = 'CURRENCY',
  DIRECTION = 'DIRECTION',
  INSTALLMENT = 'INSTALLMENT',
  INVESTMENT_OR_LOCKED = 'INVESTMENT_OR_LOCKED',
  NOT_FOUND = 'NOT_FOUND',
  OTHER_TRIP = 'OTHER_TRIP',
  OWNER_NOT_ALLOWED = 'OWNER_NOT_ALLOWED',
  PROJECTED = 'PROJECTED',
  SERIES = 'SERIES',
  SPLIT = 'SPLIT',
  STOCK_PURCHASE = 'STOCK_PURCHASE',
  SYSTEM_ROW = 'SYSTEM_ROW',
  TRANSFER = 'TRANSFER',
}

export interface SettlementAccount {
  archived: boolean;
  currency: string;
  id: string;
  name: string;
  owner: OwnerType;
  ownerId: string;
}
export interface SettlementLinkFacts {
  accountId: null | string;
  alreadySettlement: boolean;
  cardRow: boolean;
  categoryId: string;
  currency: string;
  date: string;
  externalLock: boolean;
  installment: boolean;
  owner: OwnerType;
  ownerId: string;
  projected: boolean;
  series: boolean;
  split: boolean;
  stockPurchase: boolean;
  systemRow: boolean;
  transfer: boolean;
  tripId: null | string;
  type: 'EXPENSE' | 'INCOME';
  value: number;
}
export interface SettlementRowCandidate {
  accountId: string;
  accountName: string;
  categoryId: string;
  categoryName: string;
  date: string;
  description: string;
  id: string;
  value: number;
}
export interface SettlementRowSummary {
  accountId: null | string;
  accountName: null | string;
  id: string;
  owner: OwnerType;
  ownerId: string;
}
