import { DayTask } from '@routine/domain/entity/DayTask';
import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import {
  MarkLite,
  ReportMark,
  RoutineTaskMarkEntity,
} from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import { RoutineMarkStatus, RoutineSkipReasonKey } from '@routine/domain/enum';

// Spec 176: `weight` is the stored mark weight or, when null, the task weight; `marks` counts the DONE rows.
export interface DoneWeightRow {
  doneById: null | string;
  marks: number;
  taskId: string;
  weight: number;
}
// What the rules run against inside the task lock.
export interface IRoutineMarkRepository {
  countByRoutine(routineId: string): Promise<number>;
  countByTasks(routineId: string): Promise<Map<string, number>>;
  // ONE read: the active tasks of the active routines of the owners.
  findDayTasks(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Promise<DayTask[]>;
  // Spec 180: ONE joined read, the active EXACT-time INTERVAL and ONCE tasks alive in [from, to] of the active routines of the
  // owners (every owner when `owners` is undefined), or of one routine.
  findTimedTasks(input: {
    from: string;
    owners?: Pick<OwnerAccess, 'owner' | 'ownerId'>[];
    routineId?: string;
    to: string;
  }): Promise<DayTask[]>;
  // Spec 176: ONE read, the active tasks of the active routines of the family (same shape as `findDayTasks`).
  findFamilyTasks(familyId: string): Promise<DayTask[]>;
  // ONE read: the marks of the window plus every mark of the open ONCE tasks.
  findMarks(input: {
    from: string;
    onceTaskIds: string[];
    taskIds: string[];
    to: string;
  }): Promise<RoutineTaskMarkEntity[]>;
  // Spec 183: ONE statement, seven scalar columns, of the marks of the tasks due in [from, to] (no query without tasks).
  findReportMarks(input: { from: string; taskIds: string[]; to: string }): Promise<ReportMark[]>;
  // Spec 182: ONE statement, scalar columns only, of every mark of the routine's tasks due on or after `from`.
  findMarkSummaries(input: { from: string; routineId: string }): Promise<MarkLite[]>;
  // Spec 182: ONE read, the marks of one task due in [from, to] (plus every mark of the task when `once`).
  findTaskMarks(input: {
    from: string;
    once: boolean;
    taskId: string;
    to: string;
  }): Promise<RoutineTaskMarkEntity[]>;
  // Spec 178: ONE read, the tasks of the owners INCLUDING archived tasks and routines (same shape as `findDayTasks`).
  findWeekTasks(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Promise<DayTask[]>;
  // Spec 176: ONE aggregate read of the DONE marks of the family tasks (archived included) due in the range.
  sumDoneWeights(input: { familyId: string; from: string; to: string }): Promise<DoneWeightRow[]>;
  // Archived tasks and routines included, so the use case can answer TASK_ARCHIVED.
  findTaskForMark(
    taskId: string,
  ): Promise<{ routine: RoutineEntity; task: RoutineTaskEntity } | null>;
  // Locks the task row (SELECT ... FOR UPDATE) inside one transaction, then runs the work.
  withTaskLock<T>(taskId: string, work: (marks: MarkTx) => Promise<T>): Promise<T>;
}
export interface MarkTx {
  countDoneInRange(
    taskId: string,
    from: string,
    to: string,
    exceptDueDate: string,
  ): Promise<number>;
  // Spec 179: ONE insert of the skipped marks of a batch (the dates were checked unmarked under the task lock).
  createMany(writes: RoutineMarkWrite[]): Promise<RoutineTaskMarkEntity[]>;
  delete(taskId: string, dueDate: string): Promise<boolean>;
  // Spec 177: the OPEN requests with the occurrence on either side become EXPIRED / MARKED; returns how many.
  expireOpenRequests(taskId: string, dueDate: string): Promise<number>;
  // Spec 179: the OPEN requests with any of the occurrences on either side become EXPIRED / MARKED; returns how many.
  expireOpenRequestsOn(taskId: string, dueDates: string[]): Promise<number>;
  find(taskId: string, dueDate: string): Promise<null | RoutineTaskMarkEntity>;
  // Spec 179: the marks of the task on those dates, ONE read.
  findMany(taskId: string, dueDates: string[]): Promise<RoutineTaskMarkEntity[]>;
  // Spec 177 FR 5: the per-date override of the occurrence (its owner is the stored turn of the mark).
  findOverride(taskId: string, dueDate: string): Promise<null | RoutineTurnOverride>;
  // Spec 179: the overrides of the task on those dates, ONE read.
  findOverrides(taskId: string, dueDates: string[]): Promise<RoutineTurnOverride[]>;
  upsert(write: RoutineMarkWrite): Promise<RoutineTaskMarkEntity>;
}
export interface RoutineMarkWrite {
  doneById: null | string;
  doneOn: string;
  dueDate: string;
  id: string;
  markedAt: Date;
  markedById: string;
  skipReason: null | string;
  skipReasonKey: null | RoutineSkipReasonKey;
  status: RoutineMarkStatus;
  taskId: string;
  // Spec 175: null on ASSIGNEES tasks; on replace the stored value is passed again.
  turnUserId: null | string;
  // Spec 176: the task weight at write time (family tasks; null on personal tasks).
  weight: null | number;
}
