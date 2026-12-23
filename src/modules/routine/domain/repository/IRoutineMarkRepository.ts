import { DayTask } from '@routine/domain/entity/DayTask';
import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineMarkStatus, RoutineSkipReasonKey } from '@routine/domain/enum';

// What the rules run against inside the task lock.
export interface IRoutineMarkRepository {
  countByRoutine(routineId: string): Promise<number>;
  countByTasks(routineId: string): Promise<Map<string, number>>;
  // ONE read: the active tasks of the active routines of the owners.
  findDayTasks(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Promise<DayTask[]>;
  // ONE read: the marks of the window plus every mark of the open ONCE tasks.
  findMarks(input: {
    from: string;
    onceTaskIds: string[];
    taskIds: string[];
    to: string;
  }): Promise<RoutineTaskMarkEntity[]>;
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
  delete(taskId: string, dueDate: string): Promise<boolean>;
  find(taskId: string, dueDate: string): Promise<null | RoutineTaskMarkEntity>;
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
}
