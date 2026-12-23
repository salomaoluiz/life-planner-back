import FinancingEntity from '@finance/domain/entity/FinancingEntity';
import FinancingEventEntity from '@finance/domain/entity/FinancingEventEntity';
import { FinancingPaymentRow } from '@finance/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// A car financing: R$ 40.000,00, 1,49% a.m., 25 installments from 2027-01, due on day 5.
export function buildEvent(
  overrides: Partial<ConstructorParameters<typeof FinancingEventEntity>[0]> = {},
) {
  return new FinancingEventEntity({
    createdAt: new Date('2027-01-10T10:00:00.000Z'),
    date: '2027-01-10',
    financingId: 'financing-1',
    id: 'event-1',
    installments: 10,
    kind: 'TERM_CHANGE',
    ...overrides,
  });
}
export function buildFinancing(
  overrides: Partial<ConstructorParameters<typeof FinancingEntity>[0]> = {},
) {
  return new FinancingEntity({
    accountId: 'account-1',
    amortizationMode: 'REDUCE_INSTALLMENT',
    categoryId: 'category-1',
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    fees: [],
    id: 'financing-1',
    installments: 25,
    name: 'Car',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    paymentDay: 5,
    principal: 4000000,
    rateUnit: 'MONTH',
    rateValue: 1.49,
    startMonth: '2027-01',
    updatedAt: new Date('2026-12-01T10:00:00.000Z'),
    ...overrides,
  });
}
// Spec 171: the apartment paid with a fixed installment (R$ 178.500,00, 10,5% a.a., fees R$ 87,30, 87 months).
export function buildFixedFinancing(
  overrides: Partial<ConstructorParameters<typeof FinancingEntity>[0]> = {},
) {
  return buildFinancing({
    amortizationMode: 'REDUCE_TERM',
    fees: [{ amount: 8730, id: 'fee-1', name: 'Admin' }],
    installmentAmount: 300000,
    installments: 87,
    name: 'Apartment',
    principal: 17850000,
    rateUnit: 'YEAR',
    rateValue: 10.5,
    termKind: 'FIXED_INSTALLMENT',
    ...overrides,
  });
}
export function buildPayment(overrides: Partial<FinancingPaymentRow> = {}): FinancingPaymentRow {
  return {
    amount: 219600,
    date: '2027-01-05',
    description: 'Car · parcela 1 de 25',
    eventId: null,
    financingId: 'financing-1',
    mode: null,
    month: '2027-01',
    transactionId: 'transaction-1',
    ...overrides,
  };
}
