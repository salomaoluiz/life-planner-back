import { Prisma } from '@db/client';
import { TASK_INCLUDE } from '@routine/data/repository/datasource/IRoutineDatasource';
import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { DoneWeightRow, RoutineMarkWrite } from '@routine/domain/repository';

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
} satisfies Prisma.RoutineTaskInclude;

export type DayTaskRow = Prisma.RoutineTaskGetPayload<{ include: typeof DAY_TASK_INCLUDE }>;
export interface IMarkUnitDatasource {
  countDoneInRange(
    taskId: string,
    from: string,
    to: string,
    exceptDueDate: string,
  ): Promise<number>;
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
  upsert(write: RoutineMarkWrite): Promise<MarkRow>;
}
export interface IRoutineMarkDatasource {
  countByRoutine(routineId: string): Promise<number>;
  countByTasks(routineId: string): Promise<{ count: number; taskId: string }[]>;
  findDayTasks(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Promise<DayTaskRow[]>;
  findMarks(input: {
    from: string;
    onceTaskIds: string[];
    taskIds: string[];
    to: string;
  }): Promise<MarkRow[]>;
  findMarkSummaries(input: { from: string; routineId: string }): Promise<MarkSummaryRow[]>;
  findReportMarks(input: { from: string; taskIds: string[]; to: string }): Promise<ReportMarkRow[]>;
  findTaskForMark(taskId: string): Promise<null | TaskWithRoutineRow>;
  findTaskMarks(input: {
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
export type MarkRow = Prisma.RoutineTaskMarkGetPayload<object>;
export type ReportMarkRow = Pick<
  MarkRow,
  'done_by_id' | 'done_on' | 'due_date' | 'status' | 'task_id' | 'turn_user_id' | 'weight'
>;
export type MarkSummaryRow = Pick<MarkRow, 'done_on' | 'due_date' | 'status' | 'task_id'>;
export type TaskWithRoutineRow = Prisma.RoutineTaskGetPayload<{
  include: { routine: true } & typeof TASK_INCLUDE;
}>;
