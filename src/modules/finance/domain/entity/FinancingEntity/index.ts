import {
  FinancingMode,
  FinancingRateUnit,
  FinancingTermKind,
} from '@finance/domain/service/FinancingSchedule';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export type FinancingEventKind =
  | 'BALANCE_ADJUSTMENT'
  | 'EXTRA_PAYMENT'
  | 'PAYMENT_CHANGE'
  | 'TERM_CHANGE';
export interface FinancingFee {
  amount: number;
  id?: string;
  name: string;
}

interface IFinancingEntity {
  accountId: string;
  amortizationMode: FinancingMode;
  archivedAt?: Date | null;
  categoryId: string;
  color?: null | string;
  createdAt: Date;
  createdBy?: null | string;
  currency?: string;
  fees: FinancingFee[];
  icon?: null | string;
  id: string;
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
  updatedAt: Date;
}

// Spec 167 FR 1: the inputs of a financing. The schedule is computed on read (`FinancingSchedule`).
class FinancingEntity {
  accountId: string;
  amortizationMode: FinancingMode;
  archivedAt: Date | null;
  categoryId: string;
  color: null | string;
  createdAt: Date;
  createdBy: null | string;
  currency: string;
  fees: FinancingFee[];
  icon: null | string;
  id: string;
  // Spec 171: cents, set when `termKind` is FIXED_INSTALLMENT.
  installmentAmount: null | number;
  // For a fixed installment: the months computed when it was saved (the schedule never reads it).
  installments: number;
  name: string;
  notes: null | string;
  owner: OwnerType;
  ownerId: string;
  paymentDay: number;
  // Integer cents, > 0.
  principal: number;
  rateUnit: FinancingRateUnit;
  // Percent with up to 4 decimals.
  rateValue: number;
  startMonth: string;
  termKind: FinancingTermKind;
  updatedAt: Date;

  constructor(params: IFinancingEntity) {
    this.accountId = params.accountId;
    this.amortizationMode = params.amortizationMode;
    this.archivedAt = params.archivedAt ?? null;
    this.categoryId = params.categoryId;
    this.color = params.color ?? null;
    this.createdAt = params.createdAt;
    this.createdBy = params.createdBy ?? null;
    this.currency = params.currency ?? 'BRL';
    this.fees = params.fees;
    this.icon = params.icon ?? null;
    this.id = params.id;
    this.installmentAmount = params.installmentAmount ?? null;
    this.installments = params.installments;
    this.name = params.name;
    this.notes = params.notes ?? null;
    this.owner = params.owner;
    this.ownerId = params.ownerId;
    this.paymentDay = params.paymentDay;
    this.principal = params.principal;
    this.rateUnit = params.rateUnit;
    this.rateValue = params.rateValue;
    this.startMonth = params.startMonth;
    this.termKind = params.termKind ?? 'SAC';
    this.updatedAt = params.updatedAt;
  }

  get feesTotal(): number {
    return this.fees.reduce((total, fee) => total + fee.amount, 0);
  }
}

export default FinancingEntity;
