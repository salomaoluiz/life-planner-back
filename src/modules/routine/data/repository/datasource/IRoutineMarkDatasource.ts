import { Prisma } from '@db/client';
import { CommentRow } from '@routine/data/repository/datasource/IRoutineCommentDatasource';
import { TASK_INCLUDE } from '@routine/data/repository/datasource/IRoutineDatasource';
import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { CommentWrite, DoneWeightRow, RoutineMarkWrite } from '@routine/domain/repository';

export const DAY_TASK_INCLUDE = {
  ...TASK_INCLUDE,
  routine: {
    select: {
      archived_at: true,
      color: true,
      icon: true,
      id: true,
      name: true,
      owner: true,
      owner_id: true,
    },
  },
  // Spec 185: the room of the task in the same join.
  room: { select: { color: true, icon: true, id: true, name: true, position: true } },
} satisfies Prisma.RoutineTaskInclude;

export type DayTaskRow = Prisma.RoutineTaskGetPayload<{ include: typeof DAY_TASK_INCLUDE }>;
export interface IMarkUnitDatasource {
  countDoneInRange(
    taskId: string,
    from: string,
    to: string,
    exceptDueDate: string,
  ): Promise<number>;
  // Spec 190: a comment written with the mark, under the task lock; null when the occurrence is at the comment limit.
  createComment(write: CommentWrite, limit: number): Promise<CommentRow | null>;
  createMany(writes: RoutineMarkWrite[]): Promise<MarkRow[]>;
  delete(taskId: string, dueDate: string): Promise<boolean>;
  expireOpenRequests(taskId: string, dueDate: string): Promise<number>;
  expireOpenRequestsOn(taskId: string, dueDates: string[]): Promise<number>;
  find(taskId: string, dueDate: string): Promise<MarkRow | null>;
  findMany(taskId: string, dueDates: string[]): Promise<MarkRow[]>;
  findOverride(
    taskId: string,
    dueDate: string,
  ): Promise<null | Prisma.RoutineTaskTurnOverrideGetPayload<object>>;
  findOverrides(
    taskId: string,
    dueDates: string[],
  ): Promise<Prisma.RoutineTaskTurnOverrideGetPayload<object>[]>;
  findPointsSettings(
    familyId: string,
  ): Promise<null | Pick<
    Prisma.RoutinePointsSettingsGetPayload<object>,
    'enabled' | 'goal_points' | 'goal_reached_month' | 'goal_reward'
  >>;
  latest(taskId: string): Promise<FloatingMarkRow | null>;
  markGoalReached(familyId: string, month: string): Promise<boolean>;
  previousTo(taskId: string, dueDate: string): Promise<MarkRow | null>;
  sumFamilyPointsInMonth(
    familyId: string,
    month: string,
    except: { dueDate: string; taskId: string },
  ): Promise<number>;
  // Spec 188: the row a DONE mark created (null clears it).
  setExpenseRow(taskId: string, dueDate: string, expenseRowId: null | string): Promise<void>;
  upsert(write: RoutineMarkWrite): Promise<MarkRow>;
}
export interface IRoutineMarkDatasource {
  countByRoutine(routineId: string): Promise<number>;
  countByTasks(routineId: string): Promise<{ count: number; taskId: string }[]>;
  findDayTasks(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Promise<DayTaskRow[]>;
  findMaintenanceMarks(input: {
    from: string;
    taskIds: string[];
    to: string;
  }): Promise<MaintenanceMarkRow[]>;
  findMarks(input: {
    floatingTaskIds?: string[];
    from: string;
    onceTaskIds: string[];
    taskIds: string[];
    to: string;
  }): Promise<FloatingMarkRow[]>;
  findMarkSummaries(input: {
    floatingTaskIds?: string[];
    from: string;
    routineId: string;
  }): Promise<MarkSummaryRow[]>;
  findReportMarks(input: {
    floatingTaskIds?: string[];
    from: string;
    taskIds: string[];
    to: string;
  }): Promise<ReportMarkRow[]>;
  findTaskForMark(taskId: string): Promise<null | TaskWithRoutineRow>;
  findTaskMarks(input: {
    floating?: boolean;
    from: string;
    once: boolean;
    taskId: string;
    to: string;
  }): Promise<MarkRow[]>;
  findTimedTasks(input: {
    from: string;
    owners?: Pick<OwnerAccess, 'owner' | 'ownerId'>[];
    routineId?: string;
    to: string;
  }): Promise<DayTaskRow[]>;
  findWeekTasks(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Promise<DayTaskRow[]>;
  sumDoneWeights(input: { familyId: string; from: string; to: string }): Promise<DoneWeightRow[]>;
  withTaskLock<T>(taskId: string, work: (unit: IMarkUnitDatasource) => Promise<T>): Promise<T>;
}
// Spec 185: a row of the raw statements; `closed_since_rotation` is null on rows that are not a latest mark.
export type FloatingMarkRow = { closed_since_rotation: null | number } & MarkRow;
export type MaintenanceMarkKind = 'LAST_DONE' | 'LATEST' | 'WINDOW';
export type MaintenanceMarkRow = { kind: MaintenanceMarkKind } & FloatingMarkRow;
export type MarkRow = Prisma.RoutineTaskMarkGetPayload<object>;
export type MarkSummaryRow = Pick<MarkRow, 'done_on' | 'due_date' | 'status' | 'task_id'>;
export type ReportMarkRow = Pick<
  MarkRow,
  'done_by_id' | 'done_on' | 'due_date' | 'status' | 'task_id' | 'turn_user_id' | 'weight'
>;
export type TaskWithRoutineRow = Prisma.RoutineTaskGetPayload<{
  include: { routine: true } & typeof TASK_INCLUDE;
}>;
