import { DayTask } from '@routine/domain/entity/DayTask';
import { dayTaskFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RecurrenceUnit, RoutineFrequencyKind } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Keep in step with the front (`groupRoutineOverdue` fixtures): today is a Monday.
export const OVERDUE_CLOCK = { minutes: 600, today: '2026-12-21' };

// Every Tuesday: the 2026-12-15 occurrence is overdue on 2026-12-21 and turns missed on the 22nd.
export function dailyTask(id: string, overrides: Partial<DayTask> = {}): DayTask {
  return dayTaskFixture({
    frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
    id,
    name: id,
    startDate: '2026-09-01',
    ...overrides,
  });
}
export function familyRoutine(name = 'House', id = 'routine-f', ownerId = 'family-1') {
  return {
    archived: false,
    color: '#4F5BD5',
    icon: 'clock-outline',
    id,
    name,
    ownerId,
    ownerType: OwnerType.FAMILY,
  };
}
export function onceTask(id: string, startDate: string): DayTask {
  return dayTaskFixture({
    frequency: { kind: RoutineFrequencyKind.ONCE },
    id,
    name: id,
    startDate,
  });
}
export function tuesdayTask(id: string, overrides: Partial<DayTask> = {}): DayTask {
  return dayTaskFixture({
    frequency: {
      interval: 1,
      kind: RoutineFrequencyKind.INTERVAL,
      unit: RecurrenceUnit.WEEK,
      weekdays: [2],
    },
    id,
    name: id,
    startDate: '2026-09-01',
    ...overrides,
  });
}
