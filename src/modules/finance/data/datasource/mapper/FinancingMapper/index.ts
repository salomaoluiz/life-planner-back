import {
  FinancingEventRow,
  FinancingPaymentDatasourceRow,
  FinancingRow,
} from '@finance/data/repository/datasource/IFinanceFinancingDatasource';
import FinancingEntity from '@finance/domain/entity/FinancingEntity';
import FinancingEventEntity from '@finance/domain/entity/FinancingEventEntity';
import { FinancingPaymentRow } from '@finance/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

function isoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

// Spec 167: snake_case rows -> entities (cents as numbers, months as `YYYY-MM`, dates as `YYYY-MM-DD`).
export class FinancingMapper {
  static eventToDomain(raw: FinancingEventRow): FinancingEventEntity {
    return new FinancingEventEntity({
      balance: raw.balance === null ? null : Number(raw.balance),
      createdAt: raw.created_at,
      createdBy: raw.created_by,
      date: isoDate(raw.date),
      financingId: raw.financing_id,
      id: raw.id,
      installmentAmount: raw.installment_amount === null ? null : Number(raw.installment_amount),
      installments: raw.installments,
      kind: raw.kind,
      mode: raw.mode,
      transactionId: raw.transaction_id,
    });
  }

  static paymentToDomain(raw: FinancingPaymentDatasourceRow): FinancingPaymentRow {
    return {
      amount: raw.value,
      date: isoDate(raw.date),
      description: raw.description,
      eventId: raw.financing_event?.id ?? null,
      financingId: raw.financing_id as string,
      mode: raw.financing_event?.mode ?? null,
      month: raw.financing_month ? isoDate(raw.financing_month).slice(0, 7) : null,
      transactionId: raw.id,
    };
  }

  static toDomain(raw: FinancingRow): FinancingEntity {
    return new FinancingEntity({
      accountId: raw.account_id,
      amortizationMode: raw.amortization_mode,
      archivedAt: raw.archived_at,
      categoryId: raw.category_id,
      color: raw.color,
      createdAt: raw.created_at,
      createdBy: raw.created_by,
      currency: raw.currency,
      fees: [...raw.fees]
        .sort((a, b) => a.position - b.position)
        .map((fee) => ({ amount: fee.amount, id: fee.id, name: fee.name })),
      icon: raw.icon,
      id: raw.id,
      installmentAmount: raw.installment_amount === null ? null : Number(raw.installment_amount),
      installments: raw.installments,
      name: raw.name,
      notes: raw.notes,
      owner: OwnerType[raw.owner as keyof typeof OwnerType],
      ownerId: raw.owner_id,
      paymentDay: raw.payment_day,
      principal: Number(raw.principal),
      rateUnit: raw.rate_unit,
      rateValue: Number(raw.rate_value),
      startMonth: isoDate(raw.start_month).slice(0, 7),
      termKind: raw.term_kind,
      updatedAt: raw.updated_at,
    });
  }
}
