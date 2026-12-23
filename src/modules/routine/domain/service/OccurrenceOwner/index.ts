import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineAssignmentMode, RoutineFrequencyKind } from '@routine/domain/enum';
import { turnOn } from '@routine/domain/service/RotationTurn';
import { RoutineRotation } from '@routine/domain/value-object/RoutineRotation';

// What `RotationTurn` and the single-assignee rule need.
export type OwnerTask = Pick<
  RoutineTaskEntity,
  'assigneeIds' | 'assignmentMode' | 'endDate' | 'frequency' | 'id' | 'startDate'
>;

export function ownerKey(taskId: string, dueDate: string): string {
  return `${taskId}|${dueDate}`;
}

// Spec 177 FR 1: the computed owner (no overrides): the rotation turn for ROTATION tasks, else the single assignee.
export function computedOwnerOn(
  task: OwnerTask,
  rotation: null | RoutineRotation,
  date: string,
): null | string {
  if (task.assignmentMode === RoutineAssignmentMode.ROTATION) {
    return rotation === null ? null : turnOn(task, rotation, date);
  }

  return task.assigneeIds.length === 1 ? task.assigneeIds[0] : null;
}
// A task has an owner when it is a rotation or has exactly one assignee.
export function hasOwner(task: OwnerTask, rotation: null | RoutineRotation): boolean {
  if (task.assignmentMode === RoutineAssignmentMode.ROTATION) {
    return rotation !== null;
  }

  return task.assigneeIds.length === 1;
}
// Spec 177 FR 1: the per-date override, else the computed owner. TIMES_PER_WEEK has no fixed date, so it never has an override.
export function ownerOn(
  task: OwnerTask,
  rotation: null | RoutineRotation,
  overrides: ReadonlyMap<string, { userId: string }>,
  date: string,
): null | string {
  if (task.frequency.kind !== RoutineFrequencyKind.TIMES_PER_WEEK) {
    const override = overrides.get(ownerKey(task.id, date));

    if (override) {
      return override.userId;
    }
  }

  return computedOwnerOn(task, rotation, date);
}
