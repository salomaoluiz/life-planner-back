import { Prisma } from '@db/client';
import { GoalEntryWrite } from '@routine/domain/repository';

export type GoalDayRow = Prisma.RoutineTaskGoalDayGetPayload<object>;
export type GoalEntryRow = Prisma.RoutineTaskGoalEntryGetPayload<object>;
export interface IRoutineGoalDatasource {
  countGoalTasksByRoutine(routineId: string): Promise<number>;
  deleteEntry(entryId: string): Promise<{ day: GoalDayRow; entry: GoalEntryRow } | null>;
  deleteLastEntry(
    taskId: string,
    dueDate: string,
  ): Promise<{ day: GoalDayRow; entry: GoalEntryRow } | null>;
  entriesOf(taskId: string, dueDate: string): Promise<GoalEntryRow[]>;
  findDay(taskId: string, dueDate: string): Promise<GoalDayRow | null>;
  findDays(pairs: { dueDate: string; taskId: string }[]): Promise<GoalDayRow[]>;
  findEntry(entryId: string): Promise<GoalEntryRow | null>;
  findEntryByClientId(taskId: string, clientId: string): Promise<GoalEntryRow | null>;
  findSeries(taskId: string, from: string, to: string): Promise<GoalDayRow[]>;
  insertEntry(write: GoalEntryWrite, id: string): Promise<{ day: GoalDayRow; entry: GoalEntryRow }>;
  setDayGoal(taskId: string, dueDate: string, goalCents: number): Promise<GoalDayRow | null>;
}
