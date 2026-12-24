import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineAssignmentMode } from '@routine/domain/enum';
import { RoutineRotation } from '@routine/domain/value-object/RoutineRotation';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';
import { TaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';

export interface ArchivedTaskView {
  archivedAt: Date;
  endDate: null | string;
  frequency: TaskFrequency;
  id: string;
  name: string;
  scheduleChangedOn: null | string;
  startDate: string;
  time: TaskTimeOfDay;
}
export interface RoutineTaskEntity {
  archivedAt: Date | null;
  assigneeIds: string[];
  assignmentMode: RoutineAssignmentMode;
  createdAt: Date;
  creatorId: null | string;
  endDate: null | string;
  frequency: TaskFrequency;
  id: string;
  name: string;
  notes: null | string;
  rotation: null | RoutineRotation;
  routineId: string;
  // Spec 182: the day the due dates last changed; null when they never did.
  scheduleChangedOn: null | string;
  startDate: string;
  time: TaskTimeOfDay;
  updatedAt: Date;
  weight: number;
}

// FR 16: a task counts as archived when it or its routine is archived.
export function isTaskArchived(
  task: Pick<RoutineTaskEntity, 'archivedAt'>,
  routine: Pick<RoutineEntity, 'archivedAt'>,
): boolean {
  return task.archivedAt !== null || routine.archivedAt !== null;
}
