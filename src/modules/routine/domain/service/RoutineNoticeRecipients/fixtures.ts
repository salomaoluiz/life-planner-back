import { DayTask } from '@routine/domain/entity/DayTask';
import { dayTaskFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import {
  RecurrenceUnit,
  RoutineAssignmentMode,
  RoutineFrequencyKind,
  RoutineRotationUnit,
  RoutineTimeKind,
} from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export const FAMILY_ID = 'family-1';
export const MEMBERS: ReadonlySet<string> = new Set(['ana', 'bia', 'caio']);

// A daily task with an exact time; the family routine unless `personal` is passed.
export function rotationTask(): DayTask {
  return timedTask({
    assignmentMode: RoutineAssignmentMode.ROTATION,
    rotation: {
      anchorDate: '2026-12-21',
      anchorPosition: 0,
      memberIds: ['ana', 'bia', 'caio'],
      unit: RoutineRotationUnit.OCCURRENCE,
    },
  });
}
export function timedTask(overrides: Partial<DayTask> = {}, personal = false): DayTask {
  return dayTaskFixture({
    frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
    id: 'task-1',
    name: 'Water the plants',
    routine: {
      archived: false,
      color: '#4F5BD5',
      icon: 'clock-outline',
      id: 'routine-1',
      name: 'House',
      ownerId: personal ? 'ana' : FAMILY_ID,
      ownerType: personal ? OwnerType.USER : OwnerType.FAMILY,
    },
    startDate: '2026-12-01',
    time: { kind: RoutineTimeKind.EXACT, time: '19:00' },
    ...overrides,
  });
}
