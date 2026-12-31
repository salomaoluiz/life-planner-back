import { RoutineForeignRow, RoutineTotalsBucket } from '@finance/domain/entity/RoutineLink';

import { compose, composeStock, lastMonths, shiftMonth } from './index';

function bucket(overrides: Partial<RoutineTotalsBucket>): RoutineTotalsBucket {
  return { count: 1, happened: true, month: '2026-12', signed: 28000, taskId: null, ...overrides };
}
function foreignRow(overrides: Partial<RoutineForeignRow>): RoutineForeignRow {
  return {
    currency: 'USD',
    date: '2026-12-05',
    happened: true,
    month: '2026-12',
    planned: false,
    signed: 1200,
    taskId: null,
    ...overrides,
  };
}
function NO_RATE(): null {
  return null;
}
function run(
  buckets: RoutineTotalsBucket[],
  foreign: RoutineForeignRow[] = [],
  rateOf: (currency: string, date: string) => null | number = NO_RATE,
  month = '2026-12',
) {
  return compose({ buckets, currentMonth: '2026-12', foreign, month, rateOf });
}

describe('shiftMonth / lastMonths', () => {
  it('SHOULD cross year boundaries', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(lastMonths('2026-03')[0]).toBe('2025-04');
    expect(lastMonths('2026-03')).toHaveLength(12);
  });
});

describe('compose month', () => {
  it('SHOULD total a paid expense', () => {
    expect(run([bucket({})]).month).toMatchObject({ approx: false, count: 1, total: 28000 });
  });

  it('SHOULD keep an unpaid row out of the total and in planned (current month)', () => {
    const { month } = run([bucket({}), bucket({ happened: false, signed: 9000 })]);

    expect(month).toMatchObject({ count: 1, planned: 9000, plannedCount: 1, total: 28000 });
  });

  it('SHOULD not carry planned on a past month', () => {
    const { month } = run([bucket({ happened: false, month: '2026-11' })], [], NO_RATE, '2026-11');

    expect(month.planned).toBeUndefined();
    expect(month.plannedCount).toBeUndefined();
  });

  it('SHOULD let an income lower the total and let it go negative', () => {
    expect(run([bucket({}), bucket({ signed: -4000 })]).month.total).toBe(24000);
    expect(run([bucket({ signed: -4000 })]).month.total).toBe(-4000);
  });

  it('SHOULD convert a foreign row and flag it approximate', () => {
    const { month } = run([], [foreignRow({})], () => 5.51);

    expect(month).toMatchObject({ approx: true, count: 1, missingRate: 0, total: 6612 });
  });

  it('SHOULD leave a row without a rate out and count it', () => {
    const { month } = run([], [foreignRow({})]);

    expect(month).toMatchObject({ approx: false, count: 0, missingRate: 1, total: 0 });
  });

  it('SHOULD convert a planned foreign row into planned', () => {
    const { month } = run([], [foreignRow({ happened: false, planned: true })], () => 5);

    expect(month).toMatchObject({ planned: 6000, plannedCount: 1, total: 0 });
  });

  it('SHOULD keep the sign of a foreign income', () => {
    expect(run([], [foreignRow({ signed: -1000 })], () => 1.5).month.total).toBe(-1500);
  });
});

describe('compose last12', () => {
  it('SHOULD round the average half up', () => {
    expect(run([bucket({ signed: 431840 })]).last12.average).toBe(35987);
    expect(run([bucket({ signed: 6 })]).last12.average).toBe(1);
    expect(run([bucket({ signed: -6 })]).last12.average).toBe(0);
  });

  it('SHOULD list 12 months oldest first across a year boundary, zeros included', () => {
    const { byMonth } = compose({
      buckets: [bucket({ month: '2026-01', signed: 100 })],
      currentMonth: '2026-01',
      foreign: [],
      month: '2026-01',
      rateOf: NO_RATE,
    }).last12;

    expect(byMonth).toHaveLength(12);
    expect(byMonth[0]).toEqual({ month: '2025-02', total: 0 });
    expect(byMonth[11]).toEqual({ month: '2026-01', total: 100 });
  });

  it('SHOULD ignore unpaid rows and months out of the window', () => {
    const { last12 } = run([
      bucket({ happened: false }),
      bucket({ month: '2025-01', signed: 5 }),
      bucket({ month: '2026-11', signed: 700 }),
    ]);

    expect(last12.total).toBe(700);
  });

  it('SHOULD order byTask by total, named before null on ties, and drop zeros', () => {
    const { byTask } = run([
      bucket({ signed: 500, taskId: null }),
      bucket({ signed: 500, taskId: 'b' }),
      bucket({ signed: 500, taskId: 'a' }),
      bucket({ signed: 900, taskId: 'z' }),
      bucket({ signed: 100, taskId: 'zero' }),
      bucket({ signed: -100, taskId: 'zero' }),
    ]).last12;

    expect(byTask.map((entry) => entry.taskId)).toEqual(['z', 'a', 'b', null]);
  });

  it('SHOULD convert foreign rows by their date and count the missing ones', () => {
    const { last12 } = run(
      [],
      [
        foreignRow({ date: '2026-12-05' }),
        foreignRow({ currency: 'EUR', date: '2026-11-02', month: '2026-11' }),
      ],
      (currency, date) => (currency === 'USD' && date === '2026-12-05' ? 5 : null),
    );

    expect(last12).toMatchObject({ approx: true, missingRate: 1, total: 6000 });
  });
});

describe('composeStock', () => {
  const groups = [
    { currency: 'BRL', month: '2026-12', noValueCount: 1, valueCents: 624 },
    { currency: 'USD', month: '2026-12', noValueCount: 0, valueCents: 100 },
    { currency: 'BRL', month: '2026-11', noValueCount: 4, valueCents: 1000 },
  ];

  it('SHOULD add BRL as is and convert the others by the month rate', () => {
    expect(
      composeStock({ currentMonth: '2026-12', groups, month: '2026-12', rateOf: () => 5 }),
    ).toEqual({ approx: true, last12: 2124, missingRate: 0, month: 1124, noValueCount: 1 });
  });

  it('SHOULD leave a group without a rate out and count it', () => {
    expect(
      composeStock({ currentMonth: '2026-12', groups, month: '2026-12', rateOf: NO_RATE }),
    ).toEqual({ approx: false, last12: 1624, missingRate: 1, month: 624, noValueCount: 1 });
  });

  it('SHOULD count withdrawals without value of the selected month only', () => {
    expect(
      composeStock({ currentMonth: '2026-12', groups, month: '2026-11', rateOf: NO_RATE })
        .noValueCount,
    ).toBe(4);
  });
});

describe('compose edges', () => {
  it('SHOULD ignore a foreign row outside the window and a planned foreign row of a past month', () => {
    const { last12, month } = run(
      [],
      [
        foreignRow({ date: '2024-01-05', month: '2024-01' }),
        foreignRow({ happened: false, month: '2026-11', planned: true }),
      ],
      () => 5,
    );

    expect(month).toMatchObject({ approx: false, count: 0, missingRate: 0, total: 0 });
    expect(last12).toMatchObject({ approx: false, missingRate: 0, total: 0 });
  });

  it('SHOULD count a missing rate only in the last 12 months for a row of another month', () => {
    const { last12, month } = run([], [foreignRow({ month: '2026-11' })], NO_RATE);

    expect(last12.missingRate).toBe(1);
    expect(month.missingRate).toBe(0);
  });

  it('SHOULD sort equal task totals with the routine row last and the tasks by id', () => {
    const { last12 } = run([
      bucket({ signed: 1000, taskId: null }),
      bucket({ signed: 1000, taskId: 'task-b' }),
      bucket({ signed: 1000, taskId: 'task-a' }),
    ]);

    expect(last12.byTask.map((entry) => entry.taskId)).toEqual(['task-a', 'task-b', null]);
  });

  it('SHOULD count the missing rate of a planned foreign row only in the month', () => {
    const { last12, month } = run([], [foreignRow({ happened: false, planned: true })], NO_RATE);

    expect(month.missingRate).toBe(1);
    expect(last12.missingRate).toBe(0);
  });

  it('SHOULD sort the routine row last whatever the insertion order', () => {
    const { last12 } = run([
      bucket({ signed: 1000, taskId: 'task-a' }),
      bucket({ signed: 1000, taskId: null }),
    ]);

    expect(last12.byTask.map((entry) => entry.taskId)).toEqual(['task-a', null]);
  });

  it('SHOULD total a stock month older than the window in the month only', () => {
    expect(
      composeStock({
        currentMonth: '2026-12',
        groups: [{ currency: 'BRL', month: '2024-01', noValueCount: 0, valueCents: 500 }],
        month: '2024-01',
        rateOf: NO_RATE,
      }),
    ).toMatchObject({ last12: 0, month: 500 });
  });

  it('SHOULD leave a stock group outside the window and the month out', () => {
    expect(
      composeStock({
        currentMonth: '2026-12',
        groups: [{ currency: 'BRL', month: '2020-01', noValueCount: 3, valueCents: 500 }],
        month: '2026-12',
        rateOf: NO_RATE,
      }),
    ).toEqual({ approx: false, last12: 0, missingRate: 0, month: 0, noValueCount: 0 });
  });
});
