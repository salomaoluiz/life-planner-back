import { RecurrenceUnit, RoutineFrequencyKind, RoutineScheduleMode } from '@routine/domain/enum';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';

import { isMaintenance } from './index';

function automatic(frequency: TaskFrequency, scheduleMode = RoutineScheduleMode.CALENDAR) {
  return isMaintenance({ frequency, maintenance: null, scheduleMode });
}
function every(interval: number, unit: RecurrenceUnit): TaskFrequency {
  if (unit === RecurrenceUnit.WEEK) {
    return { interval, kind: RoutineFrequencyKind.INTERVAL, unit, weekdays: [1] };
  }

  return { interval, kind: RoutineFrequencyKind.INTERVAL, unit };
}

describe('MaintenanceRule', () => {
  it.each([
    ['MONTH x1', every(1, RecurrenceUnit.MONTH), true],
    ['YEAR x1', every(1, RecurrenceUnit.YEAR), true],
    ['DAY x29', every(29, RecurrenceUnit.DAY), false],
    ['DAY x30', every(30, RecurrenceUnit.DAY), true],
    ['WEEK x3', every(3, RecurrenceUnit.WEEK), false],
    ['WEEK x4', every(4, RecurrenceUnit.WEEK), true],
    ['DAY x7', every(7, RecurrenceUnit.DAY), false],
    ['ONCE', { kind: RoutineFrequencyKind.ONCE } as TaskFrequency, false],
    [
      'TIMES_PER_WEEK',
      { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 2 } as TaskFrequency,
      false,
    ],
  ])('SHOULD compute %s as automatic %s', (_name, frequency, value) => {
    expect(automatic(frequency)).toEqual({ automatic: true, value });
  });

  it('SHOULD treat a task that counts from the last time done as maintenance', () => {
    expect(automatic(every(2, RecurrenceUnit.DAY), RoutineScheduleMode.FROM_LAST_DONE)).toEqual({
      automatic: true,
      value: true,
    });
  });

  it('SHOULD let a stored choice win AND keep it when the frequency changes', () => {
    expect(
      isMaintenance({
        frequency: every(1, RecurrenceUnit.YEAR),
        maintenance: false,
        scheduleMode: RoutineScheduleMode.CALENDAR,
      }),
    ).toEqual({ automatic: false, value: false });
    expect(
      isMaintenance({
        frequency: every(1, RecurrenceUnit.MONTH),
        maintenance: false,
        scheduleMode: RoutineScheduleMode.CALENDAR,
      }),
    ).toEqual({ automatic: false, value: false });
    expect(
      isMaintenance({
        frequency: every(1, RecurrenceUnit.DAY),
        maintenance: true,
        scheduleMode: RoutineScheduleMode.CALENDAR,
      }),
    ).toEqual({ automatic: false, value: true });
  });
});
