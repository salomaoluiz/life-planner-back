import { TripDayState } from '@travel/domain/enum';

import { computeDailyAllowance, perDayOf } from './index';

const parents = new Map<string, null | string>([
  ['food', null],
  ['hotel', null],
  ['transport', null],
]);
const base = {
  daysLeft: 13,
  endDate: '2027-04-26',
  otherAmount: null,
  otherInDaily: true,
  parents,
  planned: [],
  startDate: '2027-04-12',
  today: '2027-04-14',
};
const food = { amount: 1_000_000, categoryId: 'food', id: 'l1', inDaily: true };

function spent(date: string, value: number, categoryId = 'food') {
  return { categoryId, date, spent: value, system: false };
}

describe('computeDailyAllowance', () => {
  it('SHOULD divide what is left of the daily lines by the days left, ignoring today', () => {
    const result = computeDailyAllowance({
      ...base,
      dated: [spent('2027-04-12', 98_000), spent('2027-04-13', 89_000)],
      lines: [food],
    });

    expect(result.state).toBe(TripDayState.OK);
    expect(result.allowance).toEqual({
      amount: 62_538,
      leftToday: 62_538,
      spentToday: 0,
      usedBp: 0,
    });
    expect(result.days.map((day) => day.date)).toEqual(['2027-04-12', '2027-04-13', '2027-04-14']);
  });

  it('SHOULD keep the allowance when spending today and report what is left', () => {
    const result = computeDailyAllowance({
      ...base,
      dated: [spent('2027-04-12', 187_000), spent('2027-04-14', 30_540)],
      lines: [food],
    });

    expect(result.allowance).toMatchObject({ amount: 62_538, leftToday: 31_998 });
  });

  it('SHOULD turn WARNING at 80% and OVER above 100%', () => {
    function run(today: number) {
      return computeDailyAllowance({
        ...base,
        dated: [spent('2027-04-12', 187_000), spent('2027-04-14', today)],
        lines: [food],
      });
    }

    expect(run(50_031).state).toBe(TripDayState.WARNING);
    expect(run(62_538).state).toBe(TripDayState.WARNING);
    expect(run(62_539).state).toBe(TripDayState.OVER);
    expect(run(70_000).allowance?.leftToday).toBeLessThan(0);
  });

  it('SHOULD keep a line outside daily out of the allowance and list it', () => {
    const result = computeDailyAllowance({
      ...base,
      dated: [spent('2027-04-14', 40_000, 'hotel')],
      lines: [food, { amount: 500_000, categoryId: 'hotel', id: 'l2', inDaily: false }],
    });

    expect(result.allowance).toMatchObject({ spentToday: 0 });
    expect(result.outsideDaily).toEqual({ categoryIds: ['hotel'], spentToday: 40_000 });
  });

  it('SHOULD lower the allowance by planned items of daily lines', () => {
    const result = computeDailyAllowance({
      ...base,
      dated: [],
      lines: [food],
      planned: [{ categoryId: 'food', planned: 130_000, system: false }],
    });

    expect(result.allowance?.amount).toBe(66_923);
  });

  it('SHOULD count rows dated after today as spent before today', () => {
    const result = computeDailyAllowance({
      ...base,
      dated: [spent('2027-04-20', 130_000)],
      lines: [food],
    });

    expect(result.allowance?.amount).toBe(66_923);
  });

  it('SHOULD be EXHAUSTED when the daily base is not positive', () => {
    const result = computeDailyAllowance({
      ...base,
      dated: [spent('2027-04-12', 1_000_000), spent('2027-04-14', 5_000)],
      lines: [food],
    });

    expect(result).toMatchObject({
      allowance: null,
      exhaustedBy: 0,
      fallback: { spentToday: 5_000 },
      state: TripDayState.EXHAUSTED,
    });
  });

  it('SHOULD be OVER, not divide by zero, when the allowance rounds to 0 and money was spent', () => {
    const tiny = { amount: 100, categoryId: 'food', id: 'l1', inDaily: true };
    const result = computeDailyAllowance({
      ...base,
      dated: [spent('2027-04-14', 10)],
      lines: [tiny],
    });

    expect(result.allowance).toMatchObject({ amount: 7, leftToday: -3 });
    const zero = computeDailyAllowance({
      ...base,
      dated: [spent('2027-04-14', 10)],
      lines: [{ ...tiny, amount: 12 }],
    });

    expect(zero.allowance).toMatchObject({ amount: 0, leftToday: -10 });
    expect(zero.state).toBe(TripDayState.OVER);
  });

  it('SHOULD fall back to spent today and the average when no line is in daily', () => {
    const result = computeDailyAllowance({
      ...base,
      dated: [
        spent('2027-04-12', 100_000),
        spent('2027-04-13', 50_000),
        spent('2027-04-14', 30_000, 'x'),
      ],
      lines: [{ ...food, inDaily: false }],
    });

    expect(result).toMatchObject({
      allowance: null,
      fallback: { averagePerDay: 60_000, spentToday: 30_000 },
      state: TripDayState.NO_DAILY,
    });
    expect(result.days.map((day) => day.spent)).toEqual([100_000, 50_000, 30_000]);
  });

  it('SHOULD count Others as daily only with an amount and the flag', () => {
    const withOthers = computeDailyAllowance({
      ...base,
      dated: [spent('2027-04-12', 100_000, 'misc')],
      lines: [],
      otherAmount: 1_300_000,
    });
    const without = computeDailyAllowance({
      ...base,
      dated: [],
      lines: [],
      otherAmount: 1_300_000,
      otherInDaily: false,
    });

    expect(withOthers.allowance?.amount).toBe(92_307);
    expect(without.state).toBe(TripDayState.NO_DAILY);
  });

  it('SHOULD give the last day the whole base', () => {
    const result = computeDailyAllowance({
      ...base,
      dated: [spent('2027-04-12', 400_000)],
      daysLeft: 1,
      lines: [food],
      today: '2027-04-26',
    });

    expect(result.allowance?.amount).toBe(600_000);
  });
});

describe('perDayOf', () => {
  it('SHOULD floor the daily and total amounts per day', () => {
    expect(
      perDayOf({
        days: 15,
        lines: [
          { amount: 1_000_000, inDaily: true },
          { amount: 1_000_000, inDaily: false },
        ],
        otherAmount: null,
        otherInDaily: true,
        totalAmount: 2_000_000,
      }),
    ).toEqual({ daily: 66_666, days: 15, total: 133_333 });
  });
});
