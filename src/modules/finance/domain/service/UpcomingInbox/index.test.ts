import { FinanceInboxKind } from '@finance/domain/enum';

import {
  buildOrigins,
  buildTotals,
  clampMonths,
  horizonMonths,
  isInHorizon,
  OriginInfo,
  sortItems,
  UpcomingCurrent,
  UpcomingItem,
  upcomingKey,
} from './index';

function item(overrides: Partial<UpcomingItem> = {}): UpcomingItem {
  return {
    accountId: 'account-1',
    amount: 1000,
    assetId: null,
    categoryId: 'category-1',
    date: '2027-01-10',
    description: 'Car · parcela 1 de 25',
    estimated: false,
    key: 'FINANCING:origin-1:2027-01',
    kind: FinanceInboxKind.EXPENSE,
    month: '2027-01',
    originId: 'origin-1',
    owner: 'USER' as UpcomingItem['owner'],
    ownerId: 'user-1',
    source: 'FINANCING',
    toAccountId: null,
    ...overrides,
  };
}
function origin(overrides: Partial<OriginInfo> = {}): OriginInfo {
  return {
    color: null,
    estimated: false,
    icon: null,
    name: 'Car',
    originId: 'origin-1',
    ownerId: 'user-1',
    source: 'FINANCING',
    ...overrides,
  };
}

describe('upcomingKey', () => {
  it('SHOULD join source, origin and month', () => {
    expect(upcomingKey('GOAL', 'goal-1', '2027-03')).toBe('GOAL:goal-1:2027-03');
  });
});

describe('horizonMonths', () => {
  it('SHOULD list Jan to Dec of the next year when today is in December', () => {
    const months = horizonMonths('2026-12-23');

    expect(months).toHaveLength(12);
    expect(months[0]).toBe('2027-01');
    expect(months[11]).toBe('2027-12');
  });

  it('SHOULD roll over the year AND start after the current month', () => {
    expect(horizonMonths('2026-11-30', 3)).toEqual(['2026-12', '2027-01', '2027-02']);
  });

  it.each([
    [0, 1],
    [-4, 1],
    [13, 12],
    [5.9, 5],
    [Number.NaN, 12],
  ])('SHOULD clamp %p months to %p', (months, expected) => {
    expect(clampMonths(months)).toBe(expected);
  });

  it('SHOULD tell whether a month is in the horizon', () => {
    const months = horizonMonths('2026-12-23', 2);

    expect(isInHorizon('2027-02', months)).toBe(true);
    expect(isInHorizon('2026-12', months)).toBe(false);
    expect(isInHorizon('2027-03', months)).toBe(false);
  });
});

describe('sortItems', () => {
  it('SHOULD order by date, then source, then origin', () => {
    const sorted = sortItems([
      item({ date: '2027-01-10', originId: 'b', source: 'GOAL' }),
      item({ date: '2027-01-05', originId: 'z', source: 'REINVESTMENT' }),
      item({ date: '2027-01-10', originId: 'a', source: 'GOAL' }),
      item({ date: '2027-01-10', originId: 'c', source: 'FINANCING' }),
    ]);

    expect(sorted.map((entry) => `${entry.date}:${entry.source}:${entry.originId}`)).toEqual([
      '2027-01-05:REINVESTMENT:z',
      '2027-01-10:FINANCING:c',
      '2027-01-10:GOAL:a',
      '2027-01-10:GOAL:b',
    ]);
  });
});

describe('buildTotals', () => {
  it('SHOULD equal the sum of the items AND group by month and source', () => {
    const items = [
      item({ amount: 100, date: '2027-02-10', month: '2027-02' }),
      item({ amount: 200, month: '2027-01', source: 'GOAL' }),
      item({ amount: 300, month: '2027-01', source: 'REINVESTMENT' }),
    ];
    const totals = buildTotals(items);

    expect(totals.amount).toBe(600);
    expect(totals.count).toBe(3);
    expect(totals.bySource).toEqual({ FINANCING: 100, GOAL: 200, REINVESTMENT: 300 });
    expect(totals.byMonth.map((entry) => entry.month)).toEqual(['2027-01', '2027-02']);
    expect(totals.byMonth[0]).toEqual({
      amount: 500,
      bySource: { FINANCING: 0, GOAL: 200, REINVESTMENT: 300 },
      count: 2,
      month: '2027-01',
    });
    expect(totals.byMonth.reduce((sum, entry) => sum + entry.amount, 0)).toBe(totals.amount);
  });

  it('SHOULD be empty without items', () => {
    expect(buildTotals([])).toEqual({
      amount: 0,
      byMonth: [],
      bySource: { FINANCING: 0, GOAL: 0, REINVESTMENT: 0 },
      count: 0,
    });
  });
});

describe('buildOrigins', () => {
  const none: UpcomingCurrent = { inboxItemId: null, month: '2026-12', state: 'NONE' };

  it('SHOULD fill count, amount, first and last month AND next', () => {
    const [result] = buildOrigins(
      [
        item({ amount: 300, date: '2027-02-10', key: 'k2', month: '2027-02' }),
        item({ amount: 100, date: '2027-01-10', key: 'k1', month: '2027-01' }),
      ],
      [origin()],
      new Map(),
      '2026-12',
    );

    expect(result).toMatchObject({
      amount: 400,
      count: 2,
      current: none,
      firstMonth: '2027-01',
      lastMonth: '2027-02',
      next: { amount: 100, date: '2027-01-10', key: 'k1' },
    });
  });

  it('SHOULD keep an origin with only an open real item AND drop one with nothing', () => {
    const open: UpcomingCurrent = { inboxItemId: 'item-1', month: '2026-12', state: 'OPEN' };
    const result = buildOrigins(
      [],
      [origin({ originId: 'with-open' }), origin({ originId: 'empty' })],
      new Map([['FINANCING:with-open', open]]),
      '2026-12',
    );

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      count: 0,
      current: open,
      firstMonth: null,
      lastMonth: null,
      next: null,
    });
  });

  it('SHOULD only count the items of the origin AND sort by next date', () => {
    const result = buildOrigins(
      [
        item({ amount: 10, date: '2027-03-01', originId: 'late' }),
        item({ amount: 20, date: '2027-01-01', originId: 'early' }),
      ],
      [origin({ originId: 'late' }), origin({ originId: 'early' })],
      new Map(),
      '2026-12',
    );

    expect(result.map((entry) => `${entry.originId}:${entry.amount}`)).toEqual([
      'early:20',
      'late:10',
    ]);
  });
});
