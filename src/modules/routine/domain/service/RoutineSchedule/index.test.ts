import { RecurrenceUnit, RoutineFrequencyKind } from '@routine/domain/enum';

import { SCHEDULE_FIXTURES } from './fixtures';
import { dueDatesBetween, isDueOn, isoWeekday, weekTarget } from './index';

describe('RoutineSchedule', () => {
  it.each(SCHEDULE_FIXTURES)('SHOULD list the due dates: $name', ({ expected, from, task, to }) => {
    expect(dueDatesBetween(task, from, to)).toEqual(expected);
  });

  it('SHOULD never be due before the start date', () => {
    const { task } = SCHEDULE_FIXTURES[0];

    expect(isDueOn(task, '2026-12-18')).toBe(false);
    expect(isDueOn(task, '2026-12-21')).toBe(true);
  });

  it('SHOULD never be due after the end date', () => {
    const { task } = SCHEDULE_FIXTURES[6];

    expect(isDueOn(task, '2026-12-24')).toBe(false);
  });

  it('SHOULD answer the weekday as ISO (Sunday is 7)', () => {
    expect(isoWeekday('2026-12-21')).toBe(1);
    expect(isoWeekday('2026-12-27')).toBe(7);
  });

  it('SHOULD answer the weekly target only for TIMES_PER_WEEK', () => {
    expect(weekTarget(SCHEDULE_FIXTURES[7].task)).toBe(2);
    expect(weekTarget(SCHEDULE_FIXTURES[0].task)).toBeNull();
    expect(SCHEDULE_FIXTURES[7].task.frequency.kind).toBe(RoutineFrequencyKind.TIMES_PER_WEEK);
  });

  it('SHOULD not be due on the days of a skipped month interval', () => {
    const task = {
      endDate: null,
      frequency: {
        interval: 3,
        kind: RoutineFrequencyKind.INTERVAL as const,
        unit: RecurrenceUnit.MONTH as const,
      },
      startDate: '2026-01-15',
    };

    expect(isDueOn(task, '2026-02-15')).toBe(false);
    expect(isDueOn(task, '2026-04-15')).toBe(true);
  });
});
