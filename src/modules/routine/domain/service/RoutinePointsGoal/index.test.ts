import { closedMonths, crossed, goalEarned, isReached, monthOf, nextMonthStart } from './index';

describe('RoutinePointsGoal', () => {
  const base = { goalPoints: 1500, month: '2026-12', reachedMonth: null };

  it('SHOULD take the month of the day the mark was done', () => {
    expect(monthOf('2026-12-31')).toBe('2026-12');
  });

  it('SHOULD sum only the rows of the month', () => {
    expect(
      goalEarned(
        [
          { month: '2026-12', points: 20 },
          { month: '2026-11', points: 35 },
          { month: '2026-12', points: 5 },
        ],
        '2026-12',
      ),
    ).toBe(25);
  });

  it('SHOULD cross at 1,480 plus 20 of a 1,500 goal', () => {
    expect(crossed({ ...base, after: 1500, before: 1480 })).toBe(true);
    expect(crossed({ ...base, after: 1499, before: 1480 })).toBe(false);
  });

  it('SHOULD NOT cross again WHEN the month was already reached OR there is no goal', () => {
    expect(crossed({ ...base, after: 1520, before: 1500, reachedMonth: '2026-12' })).toBe(false);
    expect(crossed({ ...base, after: 1500, before: 1480, goalPoints: null })).toBe(false);
  });

  it('SHOULD cross WHEN the goal is lowered below what was earned', () => {
    expect(crossed({ ...base, after: 1240, before: 1240, goalPoints: 1000 })).toBe(true);
  });

  it('SHOULD keep the month reached after an undo below the goal', () => {
    expect(
      isReached({ earned: 1400, goalPoints: 1500, month: '2026-12', reachedMonth: '2026-12' }),
    ).toBe(true);
    expect(
      isReached({ earned: 1400, goalPoints: 1500, month: '2026-12', reachedMonth: '2026-11' }),
    ).toBe(false);
    expect(
      isReached({ earned: 1500, goalPoints: 1500, month: '2026-12', reachedMonth: null }),
    ).toBe(true);
  });

  it('SHOULD list the last closed months newest first AND find the next month start', () => {
    expect(closedMonths('2027-01')).toEqual(['2026-12', '2026-11', '2026-10']);
    expect(nextMonthStart('2026-12')).toBe('2027-01-01');
    expect(nextMonthStart('2027-01')).toBe('2027-02-01');
  });
});
