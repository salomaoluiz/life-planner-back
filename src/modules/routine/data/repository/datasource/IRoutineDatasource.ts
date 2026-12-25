import { Prisma } from '@db/client';
import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import {
  RoomMoveStep,
  RoutineTaskUpdate,
  RoutineTaskWrite,
  RoutineUpdate,
  RoutineWrite,
} from '@routine/domain/repository';
import { RotationOutcome } from '@routine/domain/service/RotationRules';
import { RoutineCursor } from '@routine/domain/service/RoutineCursor';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export const TASK_INCLUDE = {
  assignees: { select: { user_id: true } },
  rotation: { include: { members: { orderBy: { position: 'asc' } } } },
  // Spec 186: the links come in the SAME joined read (no extra statement).
  stock_items: { orderBy: { position: 'asc' } },
} satisfies Prisma.RoutineTaskInclude;

export type ArchivedTaskRow = { archived_at: Date } & Pick<
  RoutineTaskRow,
  | 'archived_at'
  | 'day_period'
  | 'end_date'
  | 'frequency_interval'
  | 'frequency_kind'
  | 'frequency_unit'
  | 'id'
  | 'name'
  | 'schedule_changed_on'
  | 'start_date'
  | 'time_kind'
  | 'time_of_day'
  | 'times_per_week'
  | 'weekdays'
>;
export interface IRoutineDatasource {
  countActiveRoutines(owner: OwnerType, ownerId: string): Promise<number>;
  countActiveTasks(routineId: string): Promise<number>;
  countByOwners(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Promise<RoutineCountRow[]>;
  createRoutine(write: RoutineWrite, creatorId: string): Promise<RoutineRow>;
  createRoutineWithTasks(
    write: RoutineWrite,
    tasks: RoutineTaskWrite[],
    creatorId: string,
  ): Promise<{ routine: RoutineRow; tasks: RoutineTaskRow[] }>;
  createTask(
    routineId: string,
    write: RoutineTaskWrite,
    creatorId: string,
  ): Promise<RoutineTaskRow>;
  createTasksLocked(
    routineId: string,
    creatorId: string,
    decide: (current: { count: number; names: string[] }) => RoutineTaskWrite[],
  ): Promise<RoutineTaskRow[]>;
  deleteAssigneesByMember(familyId: string, userId: string): Promise<number>;
  deleteByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  deleteRoutine(id: string): Promise<number>;
  deleteTask(id: string): Promise<void>;
  existsRoutineName(
    owner: OwnerType,
    ownerId: string,
    name: string,
    exceptId?: string,
  ): Promise<boolean>;
  existsTaskName(routineId: string, name: string, exceptId?: string): Promise<boolean>;
  findArchivedTasks(routineId: string, limit: number): Promise<ArchivedTaskRow[]>;
  findLookups(params: {
    owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[];
    routineIds: string[];
    taskIds: string[];
  }): Promise<RoutineLookupsRow[]>;
  findRoutineById(id: string): Promise<null | RoutineRow>;
  findRoutineWithTasks(id: string): Promise<null | RoutineWithTasksRow>;
  findSummaries(routineIds: string[]): Promise<RoutineSummaryRow[]>;
  findTaskById(taskId: string): Promise<null | RoutineTaskRow>;
  findTasksByRoutine(routineId: string, limit: number): Promise<RoutineTaskRow[]>;
  listPage(query: RoutineListQuery): Promise<RoutineListRow[]>;
  moveRoutine(
    id: string,
    owner: OwnerType,
    ownerId: string,
    assigneeUserId: string,
    rooms?: RoomMoveStep[],
  ): Promise<RoutineRow>;
  reanchorRotationsOfMember(
    familyId: string,
    userId: string,
    decide: (row: RoutineTaskRow) => RotationOutcome,
  ): Promise<number>;
  updateRoutine(id: string, update: RoutineUpdate): Promise<RoutineRow>;
  updateTask(id: string, update: RoutineTaskUpdate): Promise<RoutineTaskRow>;
}
export interface RoutineCountRow {
  archived: boolean;
  count: number;
}
export interface RoutineListQuery {
  archived: boolean;
  cursor: null | RoutineCursor;
  limit: number;
  owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[];
}
export interface RoutineListRow extends RoutineRow {
  sort_key: string;
}
export interface RoutineLookupsRow {
  color: string;
  icon: string;
  id: string;
  name: string;
  tasks: { id: string; name: string }[];
}
export type RoutineRow = Prisma.RoutineGetPayload<object>;
export interface RoutineSummaryRow {
  assignee_ids: string[];
  routine_id: string;
  task_count: number;
  task_preview: string[];
}
export type RoutineTaskRow = Prisma.RoutineTaskGetPayload<{ include: typeof TASK_INCLUDE }>;
export type RoutineWithTasksRow = {
  tasks: { archived_at: Date | null; id: string; name: string }[];
} & RoutineRow;
