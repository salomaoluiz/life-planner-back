import { RoutineGoalDay, RoutineGoalEntry } from '@routine/domain/entity/RoutineGoalEntity';
import { RoutineGoalUnit } from '@routine/domain/enum';

export interface GoalEntryWrite {
  amountCents: number;
  clientId: null | string;
  dueDate: string;
  // The goal of the day, stored on the day row at its first entry.
  goal: { amountCents: number; unit: RoutineGoalUnit; unitLabel: null | string };
  loggedById: string;
  taskId: string;
}
// Spec 191: goal days and entries. The writes run inside the task lock of `IRoutineMarkRepository.withTaskLock` (and the
// transaction of the API layer), so they never lock on their own.
export interface IRoutineGoalRepository {
  countGoalTasksByRoutine(routineId: string): Promise<number>;
  // Removes one entry and keeps the day row in step (total, count, last logged); null when the entry does not exist.
  deleteEntry(entryId: string): Promise<{ day: RoutineGoalDay; entry: RoutineGoalEntry } | null>;
  // The newest entry of the day; null when the day has none.
  deleteLastEntry(
    taskId: string,
    dueDate: string,
  ): Promise<{ day: RoutineGoalDay; entry: RoutineGoalEntry } | null>;
  entriesOf(taskId: string, dueDate: string): Promise<RoutineGoalEntry[]>;
  findDay(taskId: string, dueDate: string): Promise<null | RoutineGoalDay>;
  // ONE grouped statement for the pairs; the key is `taskId|dueDate`.
  findDays(pairs: { dueDate: string; taskId: string }[]): Promise<Map<string, RoutineGoalDay>>;
  findEntry(entryId: string): Promise<null | RoutineGoalEntry>;
  findEntryByClientId(taskId: string, clientId: string): Promise<null | RoutineGoalEntry>;
  findSeries(taskId: string, from: string, to: string): Promise<RoutineGoalDay[]>;
  insertEntry(write: GoalEntryWrite): Promise<{ day: RoutineGoalDay; entry: RoutineGoalEntry }>;
  // The goal of an existing day row (today's row when the goal of the task changes); null when there is no row.
  setDayGoal(taskId: string, dueDate: string, goalCents: number): Promise<null | RoutineGoalDay>;
}
