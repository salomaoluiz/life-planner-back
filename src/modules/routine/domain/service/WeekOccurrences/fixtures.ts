// Keep in step with the front `routineWeekFixtures.ts`: the same week, people and tasks.
import { DayTask } from '@routine/domain/entity/DayTask';
import { rotationOf } from '@routine/domain/entity/mocks/routine.fixture';
import { dayTaskFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import {
  RecurrenceUnit,
  RoutineAssignmentMode,
  RoutineFrequencyKind,
  RoutineTimeKind,
} from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// The week of Monday 2026-12-21; the viewer's clock says Wednesday 23, 10:00.
export const WEEK = { from: '2026-12-21', to: '2026-12-27' };
export const CLOCK = { minutes: 600, today: '2026-12-23' };
export const NOW = new Date('2026-12-23T13:00:00.000Z');
export const VIEWER = 'user-a';
export const MEMBERS = new Set(['user-a', 'user-b', 'user-c']);

const DAILY: Pick<DayTask, 'frequency' | 'startDate'> = {
  frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
  startDate: '2026-01-01',
};

export function familyTask(id: string, overrides: Partial<DayTask> = {}): DayTask {
  return dayTaskFixture({
    ...DAILY,
    id,
    name: id,
    routine: {
      archived: false,
      color: '#4F5BD5',
      icon: 'clock-outline',
      id: 'routine-f',
      name: 'House',
      ownerId: 'fam-1',
      ownerType: OwnerType.FAMILY,
    },
    time: { kind: RoutineTimeKind.EXACT, time: '20:00' },
    ...overrides,
  });
}
export function personalTask(id: string, overrides: Partial<DayTask> = {}): DayTask {
  return dayTaskFixture({ ...DAILY, id, name: id, ...overrides });
}
// Mon/Wed/Fri [a, b, c] anchored on Monday 2026-12-21.
export function rotatingTask(id = 'task-rot'): DayTask {
  return familyTask(id, {
    assignmentMode: RoutineAssignmentMode.ROTATION,
    frequency: {
      interval: 1,
      kind: RoutineFrequencyKind.INTERVAL,
      unit: RecurrenceUnit.WEEK,
      weekdays: [1, 3, 5],
    },
    rotation: rotationOf(['user-a', 'user-b', 'user-c']),
    startDate: '2026-12-14',
  });
}
export function weeklyTask(id: string, times: number, overrides: Partial<DayTask> = {}): DayTask {
  return familyTask(id, {
    frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: times },
    startDate: '2026-12-01',
    ...overrides,
  });
}
