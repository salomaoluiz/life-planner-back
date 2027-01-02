import { DayTask } from '@routine/domain/entity/DayTask';
import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineOccurrenceCommentEntity } from '@routine/domain/entity/RoutineOccurrenceCommentEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import {
  FloatingMark,
  MarkLite,
  ReportMark,
  RoutineTaskMarkEntity,
} from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import { RoutineMarkStatus, RoutineSkipReasonKey } from '@routine/domain/enum';
import { CommentWrite } from '@routine/domain/repository/IRoutineCommentRepository';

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
  // ONE statement: the marks of the window plus every mark of the open ONCE tasks plus (spec 185) the LATEST mark of each
  // `floatingTaskIds` task, which carries `closedSinceRotation` (a mark in the window that is also the latest carries it too).
  findMarks(input: {
    floatingTaskIds?: string[];
    from: string;
    onceTaskIds: string[];
    taskIds: string[];
    to: string;
  }): Promise<(FloatingMark | RoutineTaskMarkEntity)[]>;
  // Spec 185: ONE statement for the maintenance list: the window rows, the latest mark per task and the latest DONE mark per task.
  findMaintenanceMarks(input: {
    from: string;
    taskIds: string[];
    to: string;
  }): Promise<MaintenanceMarks>;
  // Spec 183: ONE statement, seven scalar columns, of the marks of the tasks due in [from, to] (no query without tasks);
  // spec 185 adds the latest mark of each floating task.
  findReportMarks(input: {
    floatingTaskIds?: string[];
    from: string;
    taskIds: string[];
    to: string;
  }): Promise<ReportMark[]>;
  // Spec 182: ONE statement, scalar columns only, of every mark of the routine's tasks due on or after `from`
  // (spec 185: plus the latest mark of each floating task, whatever its date).
  findMarkSummaries(input: {
    floatingTaskIds?: string[];
    from: string;
    routineId: string;
  }): Promise<MarkLite[]>;
  // Spec 182: ONE read, the marks of one task due in [from, to] (plus every mark of the task when `once`, and the latest mark
  // when `floating`, spec 185).
  findTaskMarks(input: {
    floating?: boolean;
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
// Spec 185: what the maintenance list reads in one statement.
export interface MaintenanceMarks {
  // The latest DONE mark per task.
  lastDone: Map<string, RoutineTaskMarkEntity>;
  // The latest mark per task (done or skipped), with the marks closed since the rotation anchor.
  latest: Map<string, FloatingMark>;
  window: RoutineTaskMarkEntity[];
}
export interface MarkTx {
  countDoneInRange(
    taskId: string,
    from: string,
    to: string,
    exceptDueDate: string,
  ): Promise<number>;
  // Spec 190: a comment written with the mark in the same transaction (`COMMENT_LIMIT` rolls the mark back too).
  createComment(write: CommentWrite): Promise<RoutineOccurrenceCommentEntity>;
  // Spec 179: ONE insert of the skipped marks of a batch (the dates were checked unmarked under the task lock).
  createMany(writes: RoutineMarkWrite[]): Promise<RoutineTaskMarkEntity[]>;
  delete(taskId: string, dueDate: string): Promise<boolean>;
  // Spec 177: the OPEN requests with the occurrence on either side become EXPIRED / MARKED; returns how many.
  expireOpenRequests(taskId: string, dueDate: string): Promise<number>;
  // Spec 179: the OPEN requests with any of the occurrences on either side become EXPIRED / MARKED; returns how many.
  expireOpenRequestsOn(taskId: string, dueDates: string[]): Promise<number>;
  find(taskId: string, dueDate: string): Promise<null | RoutineTaskMarkEntity>;
  // Spec 185: the LATEST mark of the task (by due date) with the marks closed since the rotation anchor; null without marks.
  latest(taskId: string): Promise<FloatingMark | null>;
  // Spec 185: the latest mark of the task due BEFORE `dueDate` (the anchor an undo falls back to).
  previousTo(taskId: string, dueDate: string): Promise<null | RoutineTaskMarkEntity>;
  // Spec 179: the marks of the task on those dates, ONE read.
  findMany(taskId: string, dueDates: string[]): Promise<RoutineTaskMarkEntity[]>;
  // Spec 177 FR 5: the per-date override of the occurrence (its owner is the stored turn of the mark).
  findOverride(taskId: string, dueDate: string): Promise<null | RoutineTurnOverride>;
  // Spec 179: the overrides of the task on those dates, ONE read.
  findOverrides(taskId: string, dueDates: string[]): Promise<RoutineTurnOverride[]>;
  // Spec 189: the points goal of the family and whether points are on (ONE read of the settings row; null without a row).
  findPointsSettings(familyId: string): Promise<{
    enabled: boolean;
    goalPoints: null | number;
    goalReachedMonth: null | string;
    goalReward: null | string;
  } | null>;
  // Spec 189: conditional UPDATE; true when the family's `goal_reached_month` changed to `month` (the push goes once).
  markGoalReached(familyId: string, month: string): Promise<boolean>;
  // Spec 189: the points earned by everyone in the family in `month` (`YYYY-MM`), the mark of `exceptTaskId` on `exceptDueDate` excluded.
  sumFamilyPointsInMonth(
    familyId: string,
    month: string,
    except: { dueDate: string; taskId: string },
  ): Promise<number>;
  // Spec 188: stores (or clears) the finance row a DONE mark created.
  setExpenseRow(taskId: string, dueDate: string, expenseRowId: null | string): Promise<void>;
  upsert(write: RoutineMarkWrite): Promise<RoutineTaskMarkEntity>;
}
export interface RoutineMarkWrite {
  doneById: null | string;
  doneOn: string;
  dueDate: string;
  // Spec 188: undefined leaves the stored row alone, null clears it.
  expenseRowId?: null | string;
  id: string;
  markedAt: Date;
  markedById: string;
  // Spec 185: optional note of a DONE mark; absent or null stores no note.
  note?: null | string;
  // Spec 189: the points the mark earns its `doneById` (table 5/10/20/35/50); null = none (off, personal, SKIPPED).
  points?: null | number;
  skipReason: null | string;
  skipReasonKey: null | RoutineSkipReasonKey;
  status: RoutineMarkStatus;
  // Spec 186: undefined leaves the stored gesture alone, null clears it.
  stockGestureId?: null | string;
  taskId: string;
  // Spec 175: null on ASSIGNEES tasks; on replace the stored value is passed again.
  turnUserId: null | string;
  // Spec 176: the task weight at write time (family tasks; null on personal tasks).
  weight: null | number;
}
