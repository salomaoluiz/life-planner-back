import {
  OccurrenceStateValue,
  RoutineDayPeriod,
  RoutineMarkStatus,
  RoutineTimeKind,
} from '@routine/domain/enum';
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

function state(time: TaskTimeOfDay, minutes: number, dueDate = TODAY, mark = null) {
  return occurrenceState({ clock: { minutes, today: TODAY }, dueDate, mark, time });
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

  it('SHOULD make every unmarked past occurrence overdue, the evening one included', () => {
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
});
