import { scheduleOf } from '@finance/application/service/FinancingState';
import {
  buildEvent,
  buildFinancing,
  buildPayment,
} from '@finance/domain/entity/mocks/FinancingEntity.fixture';

import { buildFinancingHistory } from './index';

it('SHOULD list installments with their split, extras, adjustments and term changes, newest first', () => {
  const payments = [
    buildPayment({ amount: 380000 }),
    buildPayment({
      amount: 100000,
      date: '2027-01-20',
      eventId: 'e-extra',
      month: null,
      transactionId: 't2',
    }),
  ];
  const events = [
    buildEvent({ date: '2027-01-20', id: 'e-extra', kind: 'EXTRA_PAYMENT', mode: 'REDUCE_TERM' }),
    buildEvent({
      balance: 3500000,
      date: '2027-01-25',
      id: 'e-adjust',
      kind: 'BALANCE_ADJUSTMENT',
    }),
    buildEvent({ date: '2027-01-30', id: 'e-term', installments: 12 }),
    buildEvent({ date: '2027-01-21', id: 'e-orphan', kind: 'EXTRA_PAYMENT' }),
  ];
  const financing = buildFinancing();
  const schedule = scheduleOf(financing, payments, events, '2027-01');
  const items = buildFinancingHistory({ events, financing, payments, schedule });

  expect(items.map((item) => item.type)).toEqual([
    'TERM_CHANGE',
    'BALANCE_ADJUSTMENT',
    'EXTRA_PAYMENT',
    'INSTALLMENT',
  ]);
  expect(items[0].installments).toBe(12);
  expect(items[1].difference).toEqual(expect.any(Number));
  expect(items[2]).toMatchObject({ amount: 100000, mode: 'REDUCE_TERM', transactionId: 't2' });
  expect(items[3]).toMatchObject({ amount: 380000, interest: 59600 });
});

it('SHOULD attach the split only to the last row of a month', () => {
  const payments = [
    buildPayment({ amount: 100000, transactionId: 'a' }),
    buildPayment({ amount: 119600, transactionId: 'b' }),
  ];
  const financing = buildFinancing();
  const schedule = scheduleOf(financing, payments, [], '2027-01');
  const items = buildFinancingHistory({ events: [], financing, payments, schedule });

  expect(items.find((item) => item.id === 'a')?.interest).toBeUndefined();
  expect(items.find((item) => item.id === 'b')?.interest).toBe(59600);
});

it('SHOULD list a payment change with the term it replaced AND a return to SAC (spec 171 AC 8, 9)', () => {
  const financing = buildFinancing({
    installmentAmount: 300000,
    installments: 87,
    termKind: 'FIXED_INSTALLMENT',
  });
  const events = [
    buildEvent({
      date: '2027-01-10',
      id: 'e-pay',
      installmentAmount: 350000,
      installments: null,
      kind: 'PAYMENT_CHANGE',
    }),
    buildEvent({ date: '2027-01-12', id: 'e-sac', installments: 60 }),
  ];
  const schedule = scheduleOf(financing, [], events, '2027-01');
  const items = buildFinancingHistory({ events, financing, payments: [], schedule });

  expect(items[0]).toMatchObject({
    installments: 60,
    previous: { installmentAmount: 350000, termKind: 'FIXED_INSTALLMENT' },
    type: 'TERM_CHANGE',
  });
  expect(items[1]).toMatchObject({
    installmentAmount: 350000,
    previous: { installmentAmount: 300000, termKind: 'FIXED_INSTALLMENT' },
    type: 'PAYMENT_CHANGE',
  });
});

it('SHOULD omit the amounts of change events that carry none and the previous term of a SAC financing', () => {
  const financing = buildFinancing({ installments: 24 });
  const events = [
    buildEvent({
      id: 'e-pay',
      installmentAmount: null,
      installments: null,
      kind: 'PAYMENT_CHANGE',
    }),
    buildEvent({ date: '2027-01-12', id: 'e-sac', installments: null }),
  ];
  const schedule = scheduleOf(financing, [], events, '2027-01');
  const items = buildFinancingHistory({ events, financing, payments: [], schedule });

  expect(items.find((item) => item.id === 'e-pay')).toMatchObject({
    previous: { installments: 24, termKind: 'SAC' },
    type: 'PAYMENT_CHANGE',
  });
  expect(items.find((item) => item.id === 'e-sac')).toMatchObject({
    previous: { installmentAmount: undefined, termKind: 'FIXED_INSTALLMENT' },
    type: 'TERM_CHANGE',
  });
});

it('SHOULD list an extra payment of a fixed financing without its own mode', () => {
  const financing = buildFinancing({
    installmentAmount: null,
    installments: 24,
    termKind: 'FIXED_INSTALLMENT',
  });
  const events = [
    buildEvent({ id: 'e-extra', installments: null, kind: 'EXTRA_PAYMENT', mode: null }),
  ];
  const schedule = scheduleOf(financing, [], events, '2027-01');
  const items = buildFinancingHistory({
    events,
    financing,
    payments: [buildPayment({ eventId: 'e-extra', month: null })],
    schedule,
  });

  expect(items.find((item) => item.id === 'e-extra')).toMatchObject({ mode: undefined });
});
