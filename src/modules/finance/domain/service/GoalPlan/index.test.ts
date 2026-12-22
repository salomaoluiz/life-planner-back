import { itemDateOf, leftOf, neededOf, nextItemAction, planRows, stateOf } from './index';

describe('neededOf', () => {
  it('SHOULD split what is missing over the months to the deadline, rounded up (AC 1)', () => {
    expect(
      neededOf({ deadlineMonth: '2027-06', month: '2026-12', savedAtStart: 90000, target: 300000 }),
    ).toBe(30000);
  });

  it('SHOULD lower next month WHEN more than needed was saved (AC 2)', () => {
    expect(
      neededOf({
        deadlineMonth: '2027-06',
        month: '2027-01',
        savedAtStart: 124000,
        target: 300000,
      }),
    ).toBe(29400);
  });

  it('SHOULD count across years (AC 3)', () => {
    expect(
      neededOf({
        deadlineMonth: '2027-12',
        month: '2026-12',
        savedAtStart: 1200000,
        target: 3000000,
      }),
    ).toBe(138500);
  });

  it('SHOULD raise next month WHEN an investment lost value (AC 8)', () => {
    const base = { deadlineMonth: '2027-06', month: '2027-01', target: 300000 };

    expect(neededOf({ ...base, savedAtStart: 950000 - 700000 })).toBeGreaterThan(
      neededOf({ ...base, savedAtStart: 1000000 - 700000 }),
    );
  });

  it('SHOULD be 0 WHEN the target is already saved AND one month at the deadline', () => {
    expect(
      neededOf({
        deadlineMonth: '2027-06',
        month: '2027-01',
        savedAtStart: 400000,
        target: 300000,
      }),
    ).toBe(0);
    expect(
      neededOf({
        deadlineMonth: '2027-06',
        month: '2027-06',
        savedAtStart: 250000,
        target: 300000,
      }),
    ).toBe(50000);
  });
});

describe('leftOf', () => {
  it('SHOULD lower the item as money comes in and never go below 0 (AC 3)', () => {
    expect(leftOf(138500, 0)).toBe(138500);
    expect(leftOf(138500, 50000)).toBe(88500);
    expect(leftOf(138500, 100000)).toBe(38500);
    expect(leftOf(30000, 34000)).toBe(0);
  });
});

describe('planRows', () => {
  it('SHOULD list 7 months of R$ 300,00 ending at R$ 3.000,00 (AC 1)', () => {
    const rows = planRows({
      deadlineMonth: '2027-06',
      fromMonth: '2026-12',
      saved: 90000,
      target: 300000,
    });

    expect(rows).toHaveLength(7);
    expect(rows.every((row) => row.amount === 30000)).toBe(true);
    expect(rows[0]).toEqual({ amount: 30000, month: '2026-12', savedAfter: 120000 });
    expect(rows[6]).toEqual({ amount: 30000, month: '2027-06', savedAfter: 300000 });
  });

  it('SHOULD be empty WHEN the target is saved or the deadline passed', () => {
    expect(
      planRows({ deadlineMonth: '2027-06', fromMonth: '2026-12', saved: 300000, target: 300000 }),
    ).toEqual([]);
    expect(
      planRows({ deadlineMonth: '2026-10', fromMonth: '2026-12', saved: 0, target: 300000 }),
    ).toEqual([]);
  });
});

describe('stateOf', () => {
  const base = {
    currentMonth: '2026-12',
    deadlineMonth: '2027-06',
    left: 30000,
    needed: 30000,
    previousMonth: null,
    saved: 90000,
    sourcesCount: 1,
    target: 300000,
  };

  it('SHOULD be ON_TRACK by default', () => {
    expect(stateOf(base)).toBe('ON_TRACK');
  });

  it('SHOULD be AHEAD WHEN the month is complete (AC 2)', () => {
    expect(stateOf({ ...base, left: 0 })).toBe('AHEAD');
  });

  it('SHOULD be AHEAD WHEN nothing is needed but the target is not reached', () => {
    expect(stateOf({ ...base, left: 0, needed: 0 })).toBe('AHEAD');
  });

  it('SHOULD be BEHIND WHEN the previous month came in below its amount', () => {
    expect(stateOf({ ...base, previousMonth: { cameIn: 10000, needed: 30000 } })).toBe('BEHIND');
    expect(stateOf({ ...base, previousMonth: { cameIn: 30000, needed: 30000 } })).toBe('ON_TRACK');
  });

  it('SHOULD be DONE WHEN saved reaches the target, before every other state (AC 10)', () => {
    expect(stateOf({ ...base, currentMonth: '2027-09', saved: 300000, sourcesCount: 0 })).toBe(
      'DONE',
    );
  });

  it('SHOULD be OVERDUE after the deadline month with saved below the target (AC 11)', () => {
    expect(stateOf({ ...base, currentMonth: '2027-07', sourcesCount: 0 })).toBe('OVERDUE');
    expect(stateOf({ ...base, currentMonth: '2027-06' })).toBe('ON_TRACK');
  });

  it('SHOULD be NO_SOURCE WHEN no source is left, before AHEAD and BEHIND', () => {
    expect(
      stateOf({ ...base, left: 0, previousMonth: { cameIn: 0, needed: 100 }, sourcesCount: 0 }),
    ).toBe('NO_SOURCE');
  });

  it('SHOULD prefer AHEAD to BEHIND', () => {
    expect(stateOf({ ...base, left: 0, previousMonth: { cameIn: 0, needed: 100 } })).toBe('AHEAD');
  });
});

describe('itemDateOf', () => {
  it('SHOULD use the item day AND the last day of a short month', () => {
    expect(itemDateOf('2026-12', 1)).toBe('2026-12-01');
    expect(itemDateOf('2027-02', 31)).toBe('2027-02-28');
    expect(itemDateOf('2028-02', 31)).toBe('2028-02-29');
    expect(itemDateOf('2027-04', 31)).toBe('2027-04-30');
  });
});

describe('nextItemAction', () => {
  it.each([
    ['CREATE', { itemStatus: null, left: 100, state: 'ON_TRACK' }],
    ['UPDATE', { itemStatus: 'OPEN', left: 100, state: 'BEHIND' }],
    ['REOPEN', { itemStatus: 'RECORDED', left: 100, state: 'ON_TRACK' }],
    ['COMPLETE', { itemStatus: 'OPEN', left: 0, state: 'AHEAD' }],
    ['KEEP', { itemStatus: 'RECORDED', left: 0, state: 'AHEAD' }],
    ['KEEP', { itemStatus: null, left: 0, state: 'AHEAD' }],
    ['KEEP', { itemStatus: 'DISCARDED', left: 100, state: 'ON_TRACK' }],
    ['DELETE', { itemStatus: 'OPEN', left: 100, state: 'DONE' }],
    ['DELETE', { itemStatus: 'OPEN', left: 100, state: 'OVERDUE' }],
    ['DELETE', { itemStatus: 'OPEN', left: 100, state: 'NO_SOURCE' }],
    ['DELETE', { archived: true, itemStatus: 'OPEN', left: 100, state: 'ON_TRACK' }],
    ['KEEP', { itemStatus: 'DISCARDED', left: 100, state: 'DONE' }],
    ['KEEP', { itemStatus: null, left: 100, state: 'DONE' }],
  ] as const)('SHOULD answer %s', (action, input) => {
    expect(nextItemAction(input)).toBe(action);
  });
});
