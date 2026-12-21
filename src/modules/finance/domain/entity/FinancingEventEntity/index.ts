import { FinancingEventKind } from '@finance/domain/entity/FinancingEntity';
import { FinancingMode } from '@finance/domain/service/FinancingSchedule';

interface IFinancingEventEntity {
  balance?: null | number;
  createdAt: Date;
  createdBy?: null | string;
  // Calendar date `YYYY-MM-DD`.
  date: string;
  financingId: string;
  id: string;
  installments?: null | number;
  kind: FinancingEventKind;
  mode?: FinancingMode | null;
  transactionId?: null | string;
}

// Spec 167 FR 20-23: an extra payment (with its paid row), a balance adjustment or a term change.
class FinancingEventEntity {
  balance: null | number;
  createdAt: Date;
  createdBy: null | string;
  date: string;
  financingId: string;
  id: string;
  installments: null | number;
  kind: FinancingEventKind;
  mode: FinancingMode | null;
  transactionId: null | string;

  constructor(params: IFinancingEventEntity) {
    this.balance = params.balance ?? null;
    this.createdAt = params.createdAt;
    this.createdBy = params.createdBy ?? null;
    this.date = params.date;
    this.financingId = params.financingId;
    this.id = params.id;
    this.installments = params.installments ?? null;
    this.kind = params.kind;
    this.mode = params.mode ?? null;
    this.transactionId = params.transactionId ?? null;
  }
}

export default FinancingEventEntity;
