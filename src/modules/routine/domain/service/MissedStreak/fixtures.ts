import { DayTask } from '@routine/domain/entity/DayTask';
import { rotationOf } from '@routine/domain/entity/mocks/routine.fixture';
import { dayTaskFixture, markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import {
  RecurrenceUnit,
  RoutineAssignmentMode,
  RoutineFrequencyKind,
  RoutineMarkStatus,
} from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Keep in step with the front: the same dates and members (the client does not compute alerts, the API sends them).
export const STREAK_TODAY = '2026-12-23';
export const STREAK_CLOCK = { minutes: 600, today: STREAK_TODAY };

export function dailyFamilyTask(overrides: Partial<DayTask> = {}): DayTask {
  return dayTaskFixture({
    assigneeIds: ['user-a'],
    frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
    id: 'task-1',
    routine: {
      archived: false,
      color: '#4F5BD5',
      icon: 'clock-outline',
      id: 'routine-1',
      name: 'House',
      ownerId: 'family-1',
      ownerType: OwnerType.FAMILY,
    },
    startDate: '2026-09-01',
    ...overrides,
  });
}
export function mark(
  dueDate: string,
  status: RoutineMarkStatus,
  overrides: Partial<RoutineTaskMarkEntity> = {},
): RoutineTaskMarkEntity {
  return markFixture({ dueDate, id: `mark-${dueDate}`, status, ...overrides });
}
export function rotatingTask(overrides: Partial<DayTask> = {}): DayTask {
  return dailyFamilyTask({
    assigneeIds: [],
    assignmentMode: RoutineAssignmentMode.ROTATION,
    rotation: rotationOf(['user-a', 'user-b']),
    ...overrides,
  });
}
export function weeklyTask(overrides: Partial<DayTask> = {}): DayTask {
  return dailyFamilyTask({
    frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 3 },
    ...overrides,
  });
}
