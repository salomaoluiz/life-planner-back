import { GoalHistory } from '@routine/domain/service/GoalHistory';
import { HISTORY_CASE } from '@routine/domain/service/GoalHistory/fixtures';

describe('GoalHistory', () => {
  it('builds the due days, skips the skipped total and averages the closed days', () => {
    const result = GoalHistory.series(HISTORY_CASE);

    expect(result.days).toEqual([
      { date: '2027-01-01', goal: 8, total: 8 },
      { date: '2027-01-02', goal: 8, total: 6 },
      { date: '2027-01-03', skipped: true },
      { date: '2027-01-04', goal: 10, total: 3 },
    ]);
    // Today (3) is open and the skipped day stays out: (8 + 6) / 2.
    expect(result.average).toBe(7);
  });

  it('counts a closed due day without a row as 0 against the current goal', () => {
    const result = GoalHistory.series({ ...HISTORY_CASE, days: [], skipped: new Set() });

    expect(result.days[0]).toEqual({ date: '2027-01-01', goal: 10, total: 0 });
    expect(result.average).toBe(0);
  });

  it('has no average without closed days', () => {
    const result = GoalHistory.series({
      ...HISTORY_CASE,
      dueDates: ['2027-01-04'],
      skipped: new Set(),
    });

    expect(result.average).toBeUndefined();
    expect(result.days).toHaveLength(1);
  });

  it('keeps the window at 30 days and from countFrom', () => {
    const result = GoalHistory.series({ ...HISTORY_CASE, countFrom: '2027-01-02' });

    expect(result.days.map((day) => day.date)).toEqual(['2027-01-02', '2027-01-03', '2027-01-04']);
  });
});
