import FinancingEntity, { FinancingFee } from '@finance/domain/entity/FinancingEntity';
import FinancingEventEntity from '@finance/domain/entity/FinancingEventEntity';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import {
  FinancingMode,
  FinancingRateUnit,
  FinancingTermKind,
} from '@finance/domain/service/FinancingSchedule';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface CreateFinancingEventRepositoryParams {
  balance?: null | number;
  createdBy?: null | string;
  date: string;
  financingId: string;
  installmentAmount?: null | number;
  installments?: null | number;
  kind: FinancingEventKind;
  mode?: FinancingMode | null;
  transactionId?: null | string;
}
export interface CreateFinancingRepositoryParams {
  accountId: string;
  amortizationMode: FinancingMode;
  categoryId: string;
  color?: null | string;
  createdBy?: null | string;
  fees: Omit<FinancingFee, 'id'>[];
  icon?: null | string;
  installmentAmount?: null | number;
  installments: number;
  name: string;
  notes?: null | string;
  owner: OwnerType;
  ownerId: string;
  paymentDay: number;
  principal: number;
  rateUnit: FinancingRateUnit;
  rateValue: number;
  // `YYYY-MM`
  startMonth: string;
  termKind?: FinancingTermKind;
}
export type FinancingEventKind =
  | 'BALANCE_ADJUSTMENT'
  | 'EXTRA_PAYMENT'
  | 'PAYMENT_CHANGE'
  | 'TERM_CHANGE';
export interface FinancingLookup {
  color: null | string;
  icon: null | string;
  id: string;
  name: string;
  owner: OwnerType;
  ownerId: string;
}
// A paid, BRL expense row linked to a financing (FR 27). `month` is its `financing_month` (null for an extra payment).
export interface FinancingPaymentRow {
  amount: number;
  // Calendar date `YYYY-MM-DD`.
  date: string;
  description: string;
  eventId: null | string;
  financingId: string;
  mode: FinancingMode | null;
  month: null | string;
  transactionId: string;
}
// `undefined` keeps the column, `null` clears it. `fees` replaces the whole list.
export interface UpdateFinancingRepositoryParams {
  accountId?: string;
  amortizationMode?: FinancingMode;
  archivedAt?: Date | null;
  categoryId?: string;
  color?: null | string;
  fees?: Omit<FinancingFee, 'id'>[];
  icon?: null | string;
  installmentAmount?: null | number;
  installments?: number;
  name?: string;
  notes?: null | string;
  paymentDay?: number;
  principal?: number;
  rateUnit?: FinancingRateUnit;
  rateValue?: number;
  startMonth?: string;
  termKind?: FinancingTermKind;
}

// Spec 167: financings, their fees and events, and the payment rows linked to them.
export type IFinanceFinancingRepository = {
  countFinancingsByOwner(access: Pick<OwnerAccess, 'owner' | 'ownerId'>): Promise<number>;
  createFinancing(params: CreateFinancingRepositoryParams): Promise<FinancingEntity>;
  createFinancingEvent(params: CreateFinancingEventRepositoryParams): Promise<FinancingEventEntity>;
  deleteFinancing(id: string): Promise<void>;
  deleteFinancingEvent(id: string): Promise<void>;
  // Account and family deletion; idempotent. Returns the financings deleted.
  deleteFinancingsByOwner(access: Pick<OwnerAccess, 'owner' | 'ownerId'>): Promise<number>;
  // Every non-archived financing (the monthly job).
  findActiveFinancings(): Promise<FinancingEntity[]>;
  findFinancingById(id: string): Promise<FinancingEntity | undefined>;
  findFinancingEventById(id: string): Promise<FinancingEventEntity | undefined>;
  findFinancingEvents(financingIds: string[]): Promise<FinancingEventEntity[]>;
  // The financing a transaction pays, when any (null when none).
  findFinancingIdOfTransaction(transactionId: string): Promise<null | string>;
  findFinancingLookups(ids: string[]): Promise<FinancingLookup[]>;
  findFinancingPayments(financingIds: string[]): Promise<FinancingPaymentRow[]>;
  findFinancingsByOwners(owners: OwnerAccess[]): Promise<FinancingEntity[]>;
  // Clears `financing_id`/`financing_month` of a payment row (FR 26).
  unlinkTransactionFromFinancing(transactionId: string): Promise<void>;
  updateFinancing(id: string, params: UpdateFinancingRepositoryParams): Promise<FinancingEntity>;
};
