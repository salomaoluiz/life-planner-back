import { mocks, setup } from './index.mocks';

describe('rates', () => {
  it('SHOULD show 10.5% a.a. as 0.8355% a.m. and 1.49% a.m. as 19.42% a.a.', () => {
    expect(setup.monthlyRate(10.5, 'YEAR') * 100).toBeCloseTo(0.8355, 4);
    expect(setup.equivalentRate(10.5, 'YEAR')).toBeCloseTo(0.8355, 4);
    expect(setup.equivalentRate(1.49, 'MONTH')).toBeCloseTo(19.4205, 3);
    expect(setup.monthlyRate(1.49, 'MONTH')).toBe(0.0149);
  });
});

describe('month helpers', () => {
  it('SHOULD add and count months and clamp the payment day', () => {
    expect(setup.addMonths('2026-12', 1)).toBe('2027-01');
    expect(setup.addMonths('2027-01', -1)).toBe('2026-12');
    expect(setup.monthsBetween('2027-01', '2036-11')).toBe(118);
    expect(setup.paymentDateOf('2027-02', 31)).toBe('2027-02-28');
    expect(setup.paymentDateOf('2028-02', 31)).toBe('2028-02-29');
    expect(setup.paymentDateOf('2027-04', 31)).toBe('2027-04-30');
    expect(setup.paymentDateOf('2027-05', 31)).toBe('2027-05-31');
  });

  it('SHOULD derive the installments from the monthly amortization', () => {
    expect(setup.installmentsFromAmortization(17850000, 150000)).toBe(119);
    expect(setup.installmentsFromAmortization(100, 30)).toBe(4);
  });
});

describe('computeSchedule', () => {
  function run(
    financing = mocks.car,
    over: Partial<Parameters<typeof setup.computeSchedule>[0]> = {},
  ) {
    return setup.computeSchedule({
      currentMonth: '2027-01',
      events: [],
      financing,
      payments: [],
      ...over,
    });
  }

  it('SHOULD compute the apartment first and last installments (AC 1)', () => {
    const schedule = run(mocks.apartment);

    expect(schedule.months[0]).toMatchObject({
      amortization: 150000,
      fees: 8730,
      installment: 307870,
      interest: 149140,
      number: 1,
    });
    expect(schedule.months).toHaveLength(119);
    expect(schedule.lastMonth).toBe('2036-11');
    expect(schedule.months[118].balanceAfter).toBe(0);
    expect(schedule.remaining).toBe(119);
  });

  it('SHOULD compute the car installment (AC 3)', () => {
    const schedule = run();

    expect(schedule.next).toMatchObject({
      amortization: 160000,
      installment: 219600,
      interest: 59600,
    });
    expect(schedule.months).toHaveLength(25);
  });

  it('SHOULD leave B - amortization and N - 1 when the installment is paid exactly (AC 5)', () => {
    const schedule = run(mocks.car, { payments: [{ amount: 219600, month: '2027-01' }] });

    expect(schedule.months[0].paid).toMatchObject({ extra: 0, interest: 59600, principal: 160000 });
    expect(schedule.next).toMatchObject({ month: '2027-02', opening: 3840000, remaining: 24 });
  });

  it('SHOULD turn the extra of R$ 3.800,00 into amortization reducing the term (AC 6)', () => {
    const schedule = run(
      { ...mocks.car, mode: 'REDUCE_TERM' },
      { payments: [{ amount: 380000, month: '2027-01' }] },
    );

    expect(schedule.months[0].paid?.extra).toBe(160400);
    expect(schedule.next).toMatchObject({ amortization: 160000, opening: 3679600, remaining: 23 });
  });

  it('SHOULD keep the term and shrink the amortization with REDUCE_INSTALLMENT (AC 6)', () => {
    const schedule = run(mocks.car, { payments: [{ amount: 380000, month: '2027-01' }] });

    expect(schedule.next).toMatchObject({
      amortization: Math.round(3679600 / 24),
      opening: 3679600,
      remaining: 24,
    });
  });

  it('SHOULD let an extra payment event choose its own mode', () => {
    const schedule = run(mocks.car, {
      payments: [
        { amount: 219600, month: '2027-01' },
        { amount: 160400, extra: true, mode: 'REDUCE_TERM', month: '2027-01' },
      ],
    });

    expect(schedule.next?.remaining).toBe(23);
  });

  it('SHOULD capitalize the unpaid interest (AC 7)', () => {
    const schedule = run(mocks.car, { payments: [{ amount: 200000, month: '2027-01' }] });

    expect(schedule.months[0].paid).toMatchObject({ interest: 59600, principal: 140400 });
    // 2.000,00 paid on 2.196,00: 196,00 short, taken from the principal (fees 0, interest first).
    expect(schedule.next?.opening).toBe(4000000 - 140400);
  });

  it('SHOULD capitalize interest when only part of it is paid', () => {
    const schedule = run(mocks.car, { payments: [{ amount: 50000, month: '2027-01' }] });

    expect(schedule.next?.opening).toBe(4000000 + 9600);
    expect(schedule.next?.remaining).toBe(24);
  });

  it('SHOULD count a past month without payment as unpaid (AC 8)', () => {
    const schedule = run(mocks.car, { currentMonth: '2027-03' });

    expect(schedule.months[0]).toMatchObject({ paid: null, unpaid: true });
    expect(schedule.months[1].unpaid).toBe(true);
    expect(schedule.next).toMatchObject({ month: '2027-03', number: 3 });
    expect(schedule.next?.opening).toBe(
      4000000 +
        59600 +
        (4000000 + 59600) * 0.0149 -
        (4000000 + 59600) * 0.0149 +
        Math.round(4059600 * 0.0149),
    );
    expect(schedule.next?.remaining).toBe(23);
    expect(schedule.interestPaid).toBe(0);
  });

  it('SHOULD keep the installment open when only an extra payment was made', () => {
    const schedule = run(mocks.car, {
      payments: [{ amount: 1000000, extra: true, mode: 'REDUCE_INSTALLMENT', month: '2027-01' }],
    });

    expect(schedule.months[0]).toMatchObject({ settled: false, unpaid: false });
    expect(schedule.next?.month).toBe('2027-01');
    expect(schedule.months[1].opening).toBeLessThan(4000000 - 160000 - 1000000 + 1);
  });

  it('SHOULD report the difference of a balance adjustment', () => {
    const schedule = run(mocks.car, {
      events: [{ balance: 3850000, date: '2027-01-20', id: 'e1', kind: 'BALANCE_ADJUSTMENT' }],
      payments: [{ amount: 219600, month: '2027-01' }],
    });

    expect(schedule.months[0].adjustments).toEqual([{ difference: 10000, id: 'e1' }]);
  });

  it('SHOULD replace the balance with an adjustment at the close of its month', () => {
    const schedule = run(mocks.car, {
      events: [{ balance: 3000000, date: '2027-01-20', id: 'e1', kind: 'BALANCE_ADJUSTMENT' }],
      payments: [{ amount: 219600, month: '2027-01' }],
    });

    expect(schedule.next).toMatchObject({ month: '2027-02', opening: 3000000 });
  });

  it('SHOULD apply a term change to the open installment of the current month', () => {
    const schedule = run(mocks.car, {
      events: [{ date: '2027-01-10', id: 'e2', installments: 10, kind: 'TERM_CHANGE' }],
    });

    expect(schedule.next).toMatchObject({ amortization: 400000, remaining: 10 });
    expect(schedule.months).toHaveLength(10);
  });

  it('SHOULD apply a term change after the close when the month is already paid', () => {
    const schedule = run(mocks.car, {
      events: [{ date: '2027-01-10', id: 'e2', installments: 10, kind: 'TERM_CHANGE' }],
      payments: [{ amount: 219600, month: '2027-01' }],
    });

    expect(schedule.next).toMatchObject({ month: '2027-02', remaining: 10 });
  });

  it('SHOULD be paid off and show the overpayment when more than everything is paid', () => {
    const schedule = run(mocks.car, { payments: [{ amount: 5000000, month: '2027-01' }] });

    expect(schedule.next).toBeNull();
    expect(schedule.paidOffMonth).toBe('2027-01');
    expect(schedule.balance).toBe(0);
    expect(schedule.overpaid).toBe(5000000 - 59600 - 4000000);
    expect(schedule.percentPaidBp).toBe(10000);
  });

  it('SHOULD charge the last installment as balance + interest + fees', () => {
    const schedule = run({ ...mocks.car, feesTotal: 1000, installments: 1 });

    expect(schedule.months).toHaveLength(1);
    expect(schedule.next).toMatchObject({
      amortization: 4000000,
      installment: 4000000 + 59600 + 1000,
    });
  });

  it('SHOULD apply the payment to fees, then interest, then principal', () => {
    const schedule = run(mocks.apartment, { payments: [{ amount: 5000, month: '2027-01' }] });

    expect(schedule.months[0].paid).toMatchObject({ fees: 5000, interest: 0, principal: 0 });
  });

  it('SHOULD total interest paid, interest to pay and percent paid', () => {
    const schedule = run(mocks.car, { payments: [{ amount: 219600, month: '2027-01' }] });

    expect(schedule.interestPaid).toBe(59600);
    expect(schedule.amortizedTotal).toBe(160000);
    expect(schedule.percentPaidBp).toBe(400);
    expect(schedule.interestToPay).toBeGreaterThan(0);
  });
});

describe('fixed installment (spec 171)', () => {
  function run(
    financing = mocks.fixed,
    over: Partial<Parameters<typeof setup.computeSchedule>[0]> = {},
  ) {
    return setup.computeSchedule({
      currentMonth: '2027-01',
      events: [],
      financing,
      payments: [],
      ...over,
    });
  }

  it('SHOULD end the R$ 3.000,00 installment in 87 months with a smaller last one (AC 1, 3)', () => {
    const schedule = run();
    const last = schedule.months[86];

    expect(schedule.months).toHaveLength(87);
    expect(schedule.lastMonth).toBe('2034-03');
    expect(last).toMatchObject({ balanceAfter: 0, installment: 77102, number: 87 });
    expect(schedule.months[0]).toMatchObject({
      amortization: 142130,
      installment: 300000,
      interest: 149140,
      total: 87,
    });
    expect(schedule.months[1].amortization).toBe(143318);
    expect(schedule.months.slice(0, 86).every((row) => row.installment === 300000)).toBe(true);
    expect(schedule.months.reduce((total, row) => total + row.interest, 0)).toBe(7267592);
    expect(schedule.belowMinimum).toBe(false);
  });

  it('SHOULD compute the minimum installment: 157870 is below, 157871 is not (AC 2)', () => {
    expect(setup.minimumInstallmentOf(17850000, 8730, setup.monthlyRate(10.5, 'YEAR'))).toBe(
      157871,
    );
    expect(run({ ...mocks.fixed, installmentAmount: 157870 }).belowMinimum).toBe(true);
    expect(run({ ...mocks.fixed, installmentAmount: 157871 }).belowMinimum).toBe(false);
  });

  it('SHOULD keep the amount and shorten the term when more is paid (AC 4)', () => {
    const schedule = run(mocks.fixed, { payments: [{ amount: 350000, month: '2027-01' }] });

    expect(schedule.months[0].balanceAfter).toBe(17657870);
    expect(schedule.months[1]).toMatchObject({
      amortization: 143736,
      installment: 300000,
      total: 86,
    });
  });

  it('SHOULD pay fees and interest first and keep the next item when less is paid (AC 5)', () => {
    const schedule = run(mocks.fixed, { payments: [{ amount: 250000, month: '2027-01' }] });

    expect(schedule.months[0].paid).toMatchObject({
      fees: 8730,
      interest: 149140,
      principal: 92130,
    });
    expect(schedule.months[1].installment).toBe(300000);
    expect(schedule.months[1].total).toBe(87);

    const short = run(mocks.fixed, { payments: [{ amount: 100000, month: '2027-01' }] });

    expect(short.months[0].paid).toMatchObject({ interest: 91270, principal: 0 });
    expect(short.months[0].balanceAfter).toBe(17850000 + 149140 - 91270);
    expect(short.months[1].total).toBeGreaterThan(87);
  });

  it('SHOULD shorten the term with an extra amortization that reduces the term (AC 6)', () => {
    const schedule = run(mocks.fixed, {
      payments: [
        { amount: 300000, month: '2027-01' },
        { amount: 1000000, extra: true, mode: 'REDUCE_TERM', month: '2027-01' },
      ],
    });

    expect(schedule.months[0].balanceAfter).toBe(16707870);
    expect(schedule.months[1]).toMatchObject({ amortization: 151673, installment: 300000 });
    expect(schedule.months).toHaveLength(80);
    expect(schedule.lastMonth).toBe('2033-08');
    expect(schedule.interestToPay).toBe(7267592 - 149140 - 983449);
  });

  it('SHOULD lower the amount and keep the end month when the extra reduces the installment (AC 7)', () => {
    const schedule = run(mocks.fixed, {
      payments: [
        { amount: 300000, month: '2027-01' },
        { amount: 1000000, extra: true, mode: 'REDUCE_INSTALLMENT', month: '2027-01' },
      ],
    });

    expect(schedule.months[0].installmentAmount).toBe(300000);
    expect(schedule.months[1]).toMatchObject({ installment: 281871, installmentAmount: 281871 });
    expect(schedule.months).toHaveLength(87);
    expect(schedule.lastMonth).toBe('2034-03');
    expect(schedule.months[86].installment).toBeLessThanOrEqual(281871);
  });

  it('SHOULD round the new amount up to the cent', () => {
    expect(setup.reducedInstallmentAmount(1200, 0, 12, 10)).toBe(110);
    expect(
      setup.reducedInstallmentAmount(16707870, setup.monthlyRate(10.5, 'YEAR'), 86, 8730),
    ).toBe(281871);
    expect(setup.monthsToPayOff(100000, 0.01, 1, 0)).toBe(1200);
  });

  it('SHOULD pay everything off in one installment when the amount is larger than the balance', () => {
    const schedule = run({ ...mocks.fixed, installmentAmount: 5000000, principal: 100000 });

    expect(schedule.months).toHaveLength(1);
    expect(schedule.months[0]).toMatchObject({ amortization: 100000, balanceAfter: 0 });
    expect(schedule.months[0].installment).toBe(100000 + schedule.months[0].interest + 8730);

    const overpaid = run(mocks.fixed, { payments: [{ amount: 20000000, month: '2027-01' }] });

    expect(overpaid.months).toHaveLength(1);
    expect(overpaid.overpaid).toBe(1992130);
    expect(overpaid.next).toBeNull();
  });

  it('SHOULD change the amount from the open month, or from the next when it is recorded (FR 11)', () => {
    const change = {
      date: '2027-01-10',
      id: 'pay',
      installmentAmount: 350000,
      kind: 'PAYMENT_CHANGE' as const,
    };
    const open = run(mocks.fixed, { events: [change] });

    expect(open.months[0]).toMatchObject({ installment: 350000, installmentAmount: 350000 });
    expect(open.months).toHaveLength(70);

    const recorded = run(mocks.fixed, {
      events: [{ ...change, date: '2027-01-20' }],
      payments: [{ amount: 300000, month: '2027-01' }],
    });

    expect(recorded.months[0].installment).toBe(300000);
    expect(recorded.months[1]).toMatchObject({ installment: 350000, installmentAmount: 350000 });
    // Undo = the event is gone.
    expect(run(mocks.fixed, { events: [] }).months[0].installment).toBe(300000);
  });

  it('SHOULD go back to SAC with a term change, and to a fixed amount again (AC 9)', () => {
    const toSac = { date: '2027-01-10', id: 'sac', installments: 60, kind: 'TERM_CHANGE' as const };
    const toFixed = {
      date: '2027-01-11',
      id: 'fix',
      installmentAmount: 350000,
      kind: 'PAYMENT_CHANGE' as const,
    };
    const sac = run(mocks.fixed, { events: [toSac] });

    expect(sac.months).toHaveLength(60);
    expect(sac.months[0]).toMatchObject({ amortization: 297500, installmentAmount: null });
    expect(sac.belowMinimum).toBe(false);
    expect(sac.minimumInstallment).toBeNull();

    const both = run(mocks.fixed, { events: [toSac, toFixed] });

    expect(both.months[0]).toMatchObject({ installment: 350000, installmentAmount: 350000 });
    // Undo of the middle event: only the payment change is left.
    expect(run(mocks.fixed, { events: [toFixed] }).months).toHaveLength(70);
  });

  it('SHOULD turn a SAC financing into a fixed one with a payment change', () => {
    const schedule = run(
      { ...mocks.apartment, termKind: 'SAC' },
      {
        events: [
          { date: '2027-01-10', id: 'p', installmentAmount: 300000, kind: 'PAYMENT_CHANGE' },
        ],
      },
    );

    expect(schedule.months).toHaveLength(87);
    expect(schedule.months[0].installment).toBe(300000);
  });

  it('SHOULD stop at 600 months and flag below minimum after a balance adjustment (AC 11)', () => {
    const schedule = run(mocks.fixed, {
      currentMonth: '2027-02',
      events: [{ balance: 60000000, date: '2027-01-25', id: 'adjust', kind: 'BALANCE_ADJUSTMENT' }],
      payments: [{ amount: 300000, month: '2027-01' }],
    });

    expect(schedule.belowMinimum).toBe(true);
    expect(schedule.minimumInstallment).toBe(510040);
    expect(schedule.months).toHaveLength(600);
    expect(schedule.next?.amortization).toBe(0);
    expect(schedule.months[599].balanceAfter).toBe(60000000);
  });

  it('SHOULD keep SAC exactly as before (AC 12)', () => {
    const schedule = run(mocks.apartment);

    expect(schedule.months).toHaveLength(119);
    expect(schedule.months[0].installmentAmount).toBeNull();
    expect(schedule.belowMinimum).toBe(false);
    expect(schedule.minimumInstallment).toBeNull();
  });
});
