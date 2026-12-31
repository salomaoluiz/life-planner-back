import { RecurrenceUnit, RoutineFrequencyKind } from '@routine/domain/enum';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';

import { changesDueDates } from './index';

function every(
  interval: number,
  unit: Exclude<RecurrenceUnit, RecurrenceUnit.WEEK>,
): TaskFrequency {
  return { interval, kind: RoutineFrequencyKind.INTERVAL, unit };
}
function weekly(weekdays: number[]): TaskFrequency {
  return {
    interval: 1,
    kind: RoutineFrequencyKind.INTERVAL,
    unit: RecurrenceUnit.WEEK,
    weekdays,
  };
}

const start = '2026-12-01';

describe('ScheduleChange', () => {
  it('SHOULD NOT change for the same frequency', () => {
    expect(
      changesDueDates(
        { frequency: weekly([1, 3, 5]), startDate: start },
        { frequency: weekly([1, 3, 5]), startDate: start },
      ),
    ).toBe(false);
  });

  it('SHOULD ignore the order of the weekdays', () => {
    expect(
      changesDueDates(
        { frequency: weekly([3, 1, 5]), startDate: start },
        { frequency: weekly([1, 3, 5]), startDate: start },
      ),
    ).toBe(false);
  });

  it.each([
    ['interval', every(1, RecurrenceUnit.DAY), every(2, RecurrenceUnit.DAY)],
    ['unit', weekly([1]), every(1, RecurrenceUnit.DAY)],
    ['weekdays', weekly([1, 3, 5]), weekly([2, 4])],
    [
      'kind to weekly goal',
      every(1, RecurrenceUnit.DAY),
      { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 3 } as TaskFrequency,
    ],
    [
      'times per week',
      { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 3 } as TaskFrequency,
      { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 4 } as TaskFrequency,
    ],
    [
      'kind to once',
      every(1, RecurrenceUnit.DAY),
      { kind: RoutineFrequencyKind.ONCE } as TaskFrequency,
    ],
  ])('SHOULD change when the %s changes', (_name, before, after) => {
    expect(
      changesDueDates(
        { frequency: before, startDate: start },
        { frequency: after, startDate: start },
      ),
    ).toBe(true);
  });

  it('SHOULD change when only the start date moves', () => {
    expect(
      changesDueDates(
        { frequency: every(1, RecurrenceUnit.DAY), startDate: start },
        { frequency: every(1, RecurrenceUnit.DAY), startDate: '2026-12-05' },
      ),
    ).toBe(true);
  });
});
