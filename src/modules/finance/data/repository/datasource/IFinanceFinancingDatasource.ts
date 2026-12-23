import {
  FinancialFinancing,
  FinancialFinancingEvent,
  FinancialFinancingFee,
  FinancingAmortizationMode,
  FinancingEventKind,
  FinancingRateUnit,
  FinancingTermKind,
  OwnerType,
} from '@db/client';

export interface CreateFinancingDatasourceParams {
  account_id: string;
  amortization_mode: FinancingAmortizationMode;
  category_id: string;
  color?: null | string;
  created_by?: null | string;
  fees: FinancingFeeInput[];
  icon?: null | string;
  installment_amount?: bigint | null;
  installments: number;
  name: string;
  notes?: null | string;
  owner: OwnerType;
  owner_id: string;
  payment_day: number;
  principal: bigint;
  rate_unit: FinancingRateUnit;
  rate_value: number;
  start_month: Date;
  term_kind?: FinancingTermKind;
}
export interface CreateFinancingEventDatasourceParams {
  balance?: bigint | null;
  created_by?: null | string;
  date: Date;
  financing_id: string;
  installment_amount?: bigint | null;
  installments?: null | number;
  kind: FinancingEventKind;
  mode?: FinancingAmortizationMode | null;
  transaction_id?: null | string;
}
export type FinancingEventRow = FinancialFinancingEvent;
export interface FinancingFeeInput {
  amount: number;
  name: string;
  position: number;
}
export interface FinancingLookupRow {
  color: null | string;
  icon: null | string;
  id: string;
  name: string;
  owner: OwnerType;
  owner_id: string;
}
export interface FinancingOwnerRow {
  owner: OwnerType;
  owner_id: string;
}
export interface FinancingPaymentDatasourceRow {
  date: Date;
  description: string;
  financing_event: { id: string; mode: FinancingAmortizationMode | null } | null;
  financing_id: null | string;
  financing_month: Date | null;
  id: string;
  value: number;
}
export type FinancingRow = { fees: FinancialFinancingFee[] } & FinancialFinancing;
export interface UpdateFinancingDatasourceParams {
  account_id?: string;
  amortization_mode?: FinancingAmortizationMode;
  archived_at?: Date | null;
  category_id?: string;
  color?: null | string;
  fees?: FinancingFeeInput[];
  icon?: null | string;
  installment_amount?: bigint | null;
  installments?: number;
  name?: string;
  notes?: null | string;
  payment_day?: number;
  principal?: bigint;
  rate_unit?: FinancingRateUnit;
  rate_value?: number;
  start_month?: Date;
  term_kind?: FinancingTermKind;
}

// Spec 167: `financial_financings` (+ fees, events) and the payment rows linked to them.
export interface IFinanceFinancingDatasource {
  count(owner: OwnerType, ownerId: string): Promise<number>;
  create(params: CreateFinancingDatasourceParams): Promise<FinancingRow>;
  createEvent(params: CreateFinancingEventDatasourceParams): Promise<FinancingEventRow>;
  deleteById(id: string): Promise<void>;
  deleteByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  deleteEvent(id: string): Promise<void>;
  findActive(): Promise<FinancingRow[]>;
  findById(id: string): Promise<FinancingRow | null>;
  findByOwners(owners: FinancingOwnerRow[]): Promise<FinancingRow[]>;
  findEventById(id: string): Promise<FinancingEventRow | null>;
  findEvents(financingIds: string[]): Promise<FinancingEventRow[]>;
  findLookups(ids: string[]): Promise<FinancingLookupRow[]>;
  findPayments(financingIds: string[]): Promise<FinancingPaymentDatasourceRow[]>;
  findTransactionFinancingId(transactionId: string): Promise<null | string>;
  unlinkTransaction(transactionId: string): Promise<void>;
  update(id: string, params: UpdateFinancingDatasourceParams): Promise<FinancingRow>;
}
