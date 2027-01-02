import { RecurrenceUnit, RoutineFrequencyKind } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { GoalDayWindow, GoalWindowTask } from '@routine/domain/service/GoalDayWindow';

const CLOCK = { minutes: 600, today: '2027-01-10' };
const DAILY: GoalWindowTask = {
  endDate: null,
  frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
  scheduleChangedOn: null,
  startDate: '2026-12-01',
};

function reasonOf(task: GoalWindowTask, date: string): string | undefined {
  try {
    GoalDayWindow.assertDate(task, date, CLOCK);
  } catch (error) {
    return (error as RoutineError).details?.reason as string;
  }

  return undefined;
}

describe('GoalDayWindow', () => {
  it('lists up to 8 dates newest first for a daily task', () => {
    const dates = GoalDayWindow.allowedDates(DAILY, CLOCK);

    expect(dates).toHaveLength(8);
    expect(dates[0]).toBe('2027-01-10');
    expect(dates[7]).toBe('2027-01-03');
  });

  it('refuses tomorrow as FUTURE and eight days ago as TOO_OLD', () => {
    expect(reasonOf(DAILY, '2027-01-11')).toBe('FUTURE');
    expect(reasonOf(DAILY, '2027-01-02')).toBe('TOO_OLD');
    expect(reasonOf(DAILY, '2027-01-03')).toBeUndefined();
  });

  it('refuses a date that is not due', () => {
    const weekly: GoalWindowTask = {
      ...DAILY,
      // 2027-01-10 is a Sunday (7): due only on Mondays.
      frequency: {
        interval: 1,
        kind: RoutineFrequencyKind.INTERVAL,
        unit: RecurrenceUnit.WEEK,
        weekdays: [1],
      },
    };

    expect(reasonOf(weekly, '2027-01-09')).toBe('NOT_DUE');
    expect(reasonOf(weekly, '2027-01-04')).toBeUndefined();
  });

  it('refuses a date before the count start', () => {
    const changed = { ...DAILY, scheduleChangedOn: '2027-01-08' };

    expect(reasonOf(changed, '2027-01-07')).toBe('BEFORE_START');
    expect(GoalDayWindow.allowedDates(changed, CLOCK)).toEqual([
      '2027-01-10',
      '2027-01-09',
      '2027-01-08',
    ]);
  });
});
