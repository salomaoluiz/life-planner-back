import { scheduleOf } from '@finance/application/service/FinancingState';
import FinanceInboxItemEntityFixture from '@finance/domain/entity/mocks/FinanceInboxItemEntity.fixture';
import {
  buildFinancing,
  buildFixedFinancing,
  buildPayment,
} from '@finance/domain/entity/mocks/FinancingEntity.fixture';
import { FinanceInboxStatus } from '@finance/domain/enum';

import { toFinancingDetail, toFinancingSummary, toScheduleRows } from './financing-output';

function itemOf(status: FinanceInboxStatus, date = '2027-01-05') {
  return { ...new FinanceInboxItemEntityFixture().withStatus(status).build(), date, id: 'item-1' };
}
function stateWith(options: { item?: Parameters<typeof itemOf>[0]; paid?: boolean } = {}) {
  const financing = buildFinancing({ fees: [{ amount: 500, id: 'fee-1', name: 'Admin' }] });
  const payments = options.paid ? [buildPayment()] : [];

  return {
    events: [],
    financing,
    item: options.item ? itemOf(options.item) : undefined,
    payments,
    schedule: scheduleOf(financing, payments, [], '2027-01'),
  };
}

describe('toFinancingSummary', () => {
  it('SHOULD describe the current month, the rates and the status', () => {
    const summary = toFinancingSummary(stateWith({ item: FinanceInboxStatus.OPEN }), '2027-01-02');

    expect(summary).toMatchObject({
      balance: 4000000,
      current: { inboxItemId: 'item-1', installment: 220100, month: '2027-01', state: 'OPEN' },
      equivalentRate: 19.4205,
      feesTotal: 500,
      monthlyRate: 1.49,
      remainingInstallments: 25,
      status: 'ACTIVE',
    });
  });

  it('SHOULD mark an open item dated before today as OVERDUE', () => {
    const summary = toFinancingSummary(stateWith({ item: FinanceInboxStatus.OPEN }), '2027-01-20');

    expect(summary.current?.state).toBe('OVERDUE');
  });

  it('SHOULD map discarded and recorded months', () => {
    expect(
      toFinancingSummary(stateWith({ item: FinanceInboxStatus.DISCARDED }), '2027-01-20').current
        ?.state,
    ).toBe('DISCARDED');
    expect(toFinancingSummary(stateWith({ paid: true }), '2027-01-20').current).toMatchObject({
      inboxItemId: null,
      state: 'RECORDED',
    });
    expect(toFinancingSummary(stateWith(), '2027-01-20').current?.state).toBe('OPEN');
  });

  it('SHOULD answer a null current month outside the schedule AND the archived status', () => {
    expect(toFinancingSummary(stateWith(), '2025-01-20').current).toBeNull();

    const archived = stateWith();
    archived.financing.archivedAt = new Date();

    expect(toFinancingSummary(archived, '2027-01-02').status).toBe('ARCHIVED');
  });

  it('SHOULD answer PAID_OFF when no installment is left', () => {
    const financing = buildFinancing({ installments: 1 });
    const payments = [buildPayment({ amount: 4059600 })];
    const state = {
      events: [],
      financing,
      item: undefined,
      payments,
      schedule: scheduleOf(financing, payments, [], '2027-01'),
    };

    expect(toFinancingSummary(state, '2027-01-20')).toMatchObject({
      paidOffMonth: '2027-01',
      status: 'PAID_OFF',
    });
  });
});

describe('toFinancingDetail', () => {
  it('SHOULD add the fees, the term, the totals and the next installment', () => {
    const detail = toFinancingDetail(stateWith(), '2027-01-02');

    expect(detail).toMatchObject({
      fees: [{ amount: 500, id: 'fee-1', name: 'Admin' }],
      installments: 25,
      next: { installment: 220100, month: '2027-01', number: 1 },
      overpaid: 0,
      startMonth: '2027-01',
    });
    expect(detail.interestToPay).toBeGreaterThan(0);
  });

  it('SHOULD answer a null next installment once everything is paid', () => {
    const financing = buildFinancing({ installments: 1 });
    const payments = [buildPayment({ amount: 4059600 })];
    const state = {
      events: [],
      financing,
      item: undefined,
      payments,
      schedule: scheduleOf(financing, payments, [], '2027-01'),
    };

    expect(toFinancingDetail(state, '2027-01-20').next).toBeNull();
  });
});

describe('toScheduleRows', () => {
  it('SHOULD list the months from the next installment on', () => {
    const rows = toScheduleRows(stateWith({ paid: true }));

    expect(rows[0].month).toBe('2027-02');
    expect(rows).toHaveLength(24);
  });
});

describe('fixed installment (spec 171)', () => {
  function fixedState(financing = buildFixedFinancing()) {
    return {
      events: [],
      financing,
      item: undefined,
      payments: [],
      schedule: scheduleOf(financing, [], [], '2027-01'),
    };
  }

  it('SHOULD describe a fixed installment financing and a SAC one', () => {
    expect(toFinancingSummary(fixedState(), '2027-01-02')).toMatchObject({
      belowMinimum: false,
      current: { amortization: 142130, installment: 300000, interest: 149140 },
      installmentAmount: 300000,
      minimumInstallment: 157871,
      remainingInstallments: 87,
      termKind: 'FIXED_INSTALLMENT',
    });
    expect(toFinancingSummary(stateWith(), '2027-01-02')).toMatchObject({
      belowMinimum: false,
      installmentAmount: null,
      minimumInstallment: null,
      termKind: 'SAC',
    });
  });

  it('SHOULD flag a fixed installment that does not cover the interest (AC 11)', () => {
    const state = fixedState(buildFixedFinancing({ installmentAmount: 100000 }));

    expect(toFinancingSummary(state, '2027-01-02')).toMatchObject({
      belowMinimum: true,
      minimumInstallment: 157871,
    });
    expect(toFinancingDetail(state, '2027-01-02').next).toMatchObject({ amortization: 0 });
  });

  it('SHOULD keep the last term of a paid off fixed financing', () => {
    const financing = buildFixedFinancing({ installmentAmount: 5000000, principal: 100000 });
    const payments = [buildPayment({ amount: 109566 })];
    const state = {
      events: [],
      financing,
      item: undefined,
      payments,
      schedule: scheduleOf(financing, payments, [], '2027-01'),
    };

    expect(toFinancingSummary(state, '2027-01-20')).toMatchObject({
      installmentAmount: 5000000,
      status: 'PAID_OFF',
      termKind: 'FIXED_INSTALLMENT',
    });
  });
});
