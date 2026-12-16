import { TripSavingsGoalState } from '@travel/domain/enum';

import {
  computeTripSavingsPlan,
  countedValue,
  monthsLeftBetween,
  perMonthOf,
  SavingsSnapshot,
  TripSavingsPlanInput,
} from './index';

function input(overrides: Partial<TripSavingsPlanInput> = {}): TripSavingsPlanInput {
  return {
    atDeadline: null,
    createdOn: '2026-11-01',
    deadline: '2027-10-09',
    inflowsThisMonth: 45000,
    monthBefore: null,
    now: snapshot(380000, 160000, 80000),
    previousMonth: null,
    target: 1500000,
    today: '2026-12-11',
    transferAmount: null,
    tripStartDate: '2027-10-10',
    ...overrides,
  };
}
function snapshot(alreadyPaid: number, ...values: number[]): SavingsSnapshot {
  return {
    alreadyPaid,
    sources: values.map((value) => ({ cap: null, rateMissing: false, value })),
  };
}

describe('countedValue', () => {
  it('SHOULD count negative as 0, apply the cap and ignore a source without rate', () => {
    expect(countedValue({ cap: null, rateMissing: false, value: -500 })).toBe(0);
    expect(countedValue({ cap: 100000, rateMissing: false, value: 160000 })).toBe(100000);
    expect(countedValue({ cap: 200000, rateMissing: false, value: 160000 })).toBe(160000);
    expect(countedValue({ cap: null, rateMissing: true, value: 160000 })).toBe(0);
  });
});

describe('monthsLeftBetween / perMonthOf', () => {
  it('SHOULD include both months and never go below 1', () => {
    expect(monthsLeftBetween('2026-12-11', '2027-10-09')).toBe(11);
    expect(monthsLeftBetween('2026-12-11', '2026-12-31')).toBe(1);
    expect(monthsLeftBetween('2026-12-11', '2026-11-30')).toBe(1);
  });

  it('SHOULD round up to whole reais', () => {
    expect(perMonthOf(880000, 11)).toBe(80000);
    expect(perMonthOf(880100, 11)).toBe(80100);
    expect(perMonthOf(0, 3)).toBe(0);
  });
});

describe('computeTripSavingsPlan', () => {
  it('SHOULD compute left, per month, percent and this month for the spec example', () => {
    const result = computeTripSavingsPlan(input());

    expect(result).toMatchObject({
      alreadyPaid: 380000,
      left: 880000,
      monthsLeft: 11,
      percentBp: 4133,
      perMonth: 80000,
      saved: 240000,
      state: TripSavingsGoalState.ON_TRACK,
      thisMonth: 45000,
    });
  });

  it('SHOULD cap a source', () => {
    const now = snapshot(380000, 160000, 80000);

    now.sources[0].cap = 100000;

    expect(computeTripSavingsPlan(input({ now })).saved).toBe(180000);
  });

  it('SHOULD be DONE when paid + saved reaches the target and ask nothing', () => {
    const result = computeTripSavingsPlan(input({ now: snapshot(900000, 700000) }));

    expect(result).toMatchObject({ perMonth: 0, state: TripSavingsGoalState.DONE });
    expect(result.percentBp).toBeGreaterThan(10000);
  });

  it('SHOULD be PLAN_ONLY without sources', () => {
    const result = computeTripSavingsPlan(input({ now: snapshot(380000) }));

    expect(result.state).toBe(TripSavingsGoalState.PLAN_ONLY);
    expect(result.thisMonth).toBeNull();
  });

  it('SHOULD be BEHIND when last month ended below what applied at its start', () => {
    const result = computeTripSavingsPlan(
      input({
        monthBefore: snapshot(380000, 150000, 80000),
        previousMonth: snapshot(380000, 160000, 100000),
      }),
    );

    expect(result.state).toBe(TripSavingsGoalState.BEHIND);
    expect(result.previousMonth).toEqual({ needed: 74200, saved: 30000 });
  });

  it('SHOULD be ON_TRACK when last month met the need', () => {
    const result = computeTripSavingsPlan(
      input({
        monthBefore: snapshot(380000, 100000),
        previousMonth: snapshot(380000, 190000),
      }),
    );

    expect(result.state).toBe(TripSavingsGoalState.ON_TRACK);
  });

  it('SHOULD never be BEHIND in the month the goal was created', () => {
    const result = computeTripSavingsPlan(
      input({
        createdOn: '2026-12-02',
        monthBefore: snapshot(380000, 150000),
        previousMonth: snapshot(380000, 150000),
      }),
    );

    expect(result.state).toBe(TripSavingsGoalState.ON_TRACK);
    expect(result.previousMonth).toBeNull();
  });

  it('SHOULD flag a monthly transfer below the need', () => {
    expect(computeTripSavingsPlan(input({ transferAmount: 60000 })).transferBelowNeed).toBe(true);
    expect(computeTripSavingsPlan(input({ transferAmount: 80000 })).transferBelowNeed).toBe(false);
  });

  it('SHOULD be FINISHED on the start date with the result at the deadline', () => {
    const result = computeTripSavingsPlan(
      input({
        atDeadline: snapshot(910000, 510000),
        now: snapshot(950000, 200000),
        today: '2027-10-10',
      }),
    );

    expect(result.state).toBe(TripSavingsGoalState.FINISHED);
    expect(result.result).toEqual({
      alreadyPaid: 910000,
      percentBp: 9467,
      saved: 510000,
      total: 1420000,
    });
    expect(result.perMonth).toBe(0);
    expect(result.transferBelowNeed).toBe(false);
  });
});
