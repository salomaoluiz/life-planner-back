import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskGoal } from '@routine/domain/entity/RoutineGoalEntity';
import { RoutineTaskStockLink } from '@routine/domain/entity/RoutineTaskStockLink';
import { RoutineAssignmentMode, RoutineScheduleMode, RoutineStockMode } from '@routine/domain/enum';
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
// Spec 185: what a FROM_LAST_DONE task needs to find its dates, built by `FloatingSchedule.attach` from the loaded marks
// (never stored): the anchor day (last done, a skip counts its due date, or `lastDoneBefore`), how many marks are on or after
// the rotation anchor and every loaded mark date.
export interface FloatingState {
  anchor: null | string;
  closedSinceRotation: number;
  markDates: ReadonlySet<string>;
}
export interface RoutineTaskEntity {
  archivedAt: Date | null;
  assigneeIds: string[];
  assignmentMode: RoutineAssignmentMode;
  createdAt: Date;
  creatorId: null | string;
  endDate: null | string;
  // Spec 185: only on a FROM_LAST_DONE task that went through `FloatingSchedule.attach` (the schedule functions read it).
  floating?: FloatingState;
  frequency: TaskFrequency;
  // Spec 191: the optional daily quantity goal (null: none).
  goal: null | RoutineTaskGoal;
  id: string;
  // Spec 185: the "last done before" day of a FROM_LAST_DONE task with no mark yet.
  lastDoneBefore: null | string;
  // Spec 185: the stored maintenance choice (null: automatic, see MaintenanceRule).
  maintenance: boolean | null;
  name: string;
  notes: null | string;
  roomId: null | string;
  rotation: null | RoutineRotation;
  routineId: string;
  scheduleMode: RoutineScheduleMode;
  // Spec 182: the day the due dates last changed; null when they never did.
  scheduleChangedOn: null | string;
  startDate: string;
  // Spec 186: when the linked stock items are taken out and the links (at most 5, ordered by position).
  stockLinks: RoutineTaskStockLink[];
  stockMode: RoutineStockMode;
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
