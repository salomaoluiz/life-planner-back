import { DayTask } from '@routine/domain/entity/DayTask';
import { dayTaskFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import {
  RecurrenceUnit,
  RoutineDayPeriod,
  RoutineFrequencyKind,
  RoutineTimeKind,
} from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Today is Wednesday 2026-12-23, 10:00 in the user's zone.
export const LINES_CLOCK = { minutes: 600, today: '2026-12-23' };
export const LINES_NOW = new Date('2026-12-23T13:00:00.000Z');

export function dailyTask(id: string, overrides: Partial<DayTask> = {}): DayTask {
  return dayTaskFixture({
    frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
    id,
    name: id,
    startDate: '2026-12-20',
    time: { kind: RoutineTimeKind.ANY },
    ...overrides,
  });
}
export function exactTask(id: string, time: string, overrides: Partial<DayTask> = {}): DayTask {
  return dailyTask(id, { time: { kind: RoutineTimeKind.EXACT, time }, ...overrides });
}
export function familyRoutine(id = 'routine-f', familyId = 'family-1') {
  return {
    archived: false,
    color: '#4F5BD5',
    icon: 'clock-outline',
    id,
    name: 'House',
    ownerId: familyId,
    ownerType: OwnerType.FAMILY,
  };
}
export function periodTask(id: string, overrides: Partial<DayTask> = {}): DayTask {
  return dailyTask(id, {
    time: { kind: RoutineTimeKind.PERIOD, period: RoutineDayPeriod.EVENING },
    ...overrides,
  });
}
