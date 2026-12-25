import { taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import {
  OccurrenceStateValue,
  RecurrenceUnit,
  RoutineDayPeriod,
  RoutineFrequencyKind,
  RoutineMarkStatus,
  RoutineScheduleMode,
  RoutineTimeKind,
} from '@routine/domain/enum';
import { attach } from '@routine/domain/service/FloatingSchedule';
import { TaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';

import { occurrencePeriod, occurrenceState } from './index';

const TODAY = '2026-12-21';
function exact(time: string): TaskTimeOfDay {
  return { kind: RoutineTimeKind.EXACT, time };
}
function period(value: RoutineDayPeriod): TaskTimeOfDay {
  return { kind: RoutineTimeKind.PERIOD, period: value };
}
const any: TaskTimeOfDay = { kind: RoutineTimeKind.ANY };

const daily = {
  frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
  startDate: '2026-11-01',
} as const;
let schedule: Partial<RoutineTaskEntity> = daily;

function state(time: TaskTimeOfDay, minutes: number, dueDate = TODAY, mark = null) {
  return occurrenceState({
    clock: { minutes, today: TODAY },
    dueDate,
    mark,
    task: taskFixture({ ...schedule, time }),
  });
}

describe('occurrencePeriod', () => {
  it.each([
    [exact('11:59'), 'MORNING'],
    [exact('12:00'), 'AFTERNOON'],
    [exact('17:59'), 'AFTERNOON'],
    [exact('18:00'), 'EVENING'],
    [period(RoutineDayPeriod.EVENING), 'EVENING'],
    [any, 'ANY'],
  ])('SHOULD place %j in %s', (time, expected) => {
    expect(occurrencePeriod(time)).toBe(expected);
  });
});

describe('occurrenceState', () => {
  beforeEach(() => {
    schedule = daily;
  });

  it('SHOULD make an EXACT time late only after it', () => {
    expect(state(exact('08:00'), 480)).toBe(OccurrenceStateValue.PENDING);
    expect(state(exact('08:00'), 481)).toBe(OccurrenceStateValue.OVERDUE);
  });

  it('SHOULD end the morning at 12:00 AND the afternoon at 18:00', () => {
    expect(state(period(RoutineDayPeriod.MORNING), 719)).toBe(OccurrenceStateValue.PENDING);
    expect(state(period(RoutineDayPeriod.MORNING), 720)).toBe(OccurrenceStateValue.OVERDUE);
    expect(state(period(RoutineDayPeriod.AFTERNOON), 1079)).toBe(OccurrenceStateValue.PENDING);
    expect(state(period(RoutineDayPeriod.AFTERNOON), 1080)).toBe(OccurrenceStateValue.OVERDUE);
  });

  it('SHOULD never make the evening or any time late on its own day', () => {
    expect(state(period(RoutineDayPeriod.EVENING), 1439)).toBe(OccurrenceStateValue.PENDING);
    expect(state(any, 1439)).toBe(OccurrenceStateValue.PENDING);
  });

  it('SHOULD make every unmarked past ONCE occurrence overdue, the evening one included', () => {
    schedule = { frequency: { kind: RoutineFrequencyKind.ONCE }, startDate: '2026-12-01' };
    expect(state(period(RoutineDayPeriod.EVENING), 0, '2026-12-20')).toBe(
      OccurrenceStateValue.OVERDUE,
    );
    expect(state(any, 0, '2026-12-14')).toBe(OccurrenceStateValue.OVERDUE);
  });

  it('SHOULD never make a future day overdue', () => {
    expect(state(exact('00:01'), 1439, '2026-12-22')).toBe(OccurrenceStateValue.PENDING);
  });

  it('SHOULD let the mark win', () => {
    expect(
      state(exact('08:00'), 900, '2026-12-20', { status: RoutineMarkStatus.DONE } as never),
    ).toBe(OccurrenceStateValue.DONE);
    expect(state(exact('08:00'), 900, TODAY, { status: RoutineMarkStatus.SKIPPED } as never)).toBe(
      OccurrenceStateValue.SKIPPED,
    );
  });

  it('SHOULD return MISSED when the next due day arrived', () => {
    schedule = daily;
    expect(state(any, 0, '2026-12-20')).toBe(OccurrenceStateValue.MISSED);
    expect(state(any, 0, '2026-12-20', { status: RoutineMarkStatus.DONE } as never)).toBe(
      OccurrenceStateValue.DONE,
    );
  });

  it('SHOULD keep ONCE overdue at any age', () => {
    schedule = { frequency: { kind: RoutineFrequencyKind.ONCE }, startDate: '2025-01-01' };
    expect(state(any, 0, '2025-01-01')).toBe(OccurrenceStateValue.OVERDUE);
  });

  it("SHOULD keep today's late occurrence OVERDUE", () => {
    schedule = daily;
    expect(state(exact('08:00'), 900)).toBe(OccurrenceStateValue.OVERDUE);
  });

  it('SHOULD keep an open date of a task counting from the last done OVERDUE at 42 days, never MISSED (spec 185)', () => {
    const task = attach(
      taskFixture({
        frequency: { interval: 3, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.MONTH },
        lastDoneBefore: '2026-08-12',
        scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
        startDate: '2026-08-12',
      }),
      [],
    );

    expect(
      occurrenceState({
        clock: { minutes: 0, today: '2026-12-24' },
        dueDate: '2026-11-12',
        mark: null,
        task,
      }),
    ).toBe(OccurrenceStateValue.OVERDUE);
  });
});
