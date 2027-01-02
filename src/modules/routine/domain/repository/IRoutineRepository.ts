import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import {
  RoutineCounts,
  RoutineEntity,
  RoutineSummaryData,
} from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskGoal } from '@routine/domain/entity/RoutineGoalEntity';
import { ArchivedTaskView, RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineRotationUnit, RoutineScheduleMode, RoutineStockMode } from '@routine/domain/enum';
import { RotationOutcome } from '@routine/domain/service/RotationRules';
import { RoutineCursor } from '@routine/domain/service/RoutineCursor';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';
import { TaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface IRoutineRepository {
  countActiveRoutines(owner: OwnerType, ownerId: string): Promise<number>;
  countActiveTasks(routineId: string): Promise<number>;
  countByOwners(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Promise<RoutineCounts>;
  createRoutine(write: RoutineWrite, creatorId: string): Promise<RoutineEntity>;
  // Spec 184: the routine and its tasks in ONE transaction (the routine insert rolls back with a task failure).
  createRoutineWithTasks(
    write: RoutineWrite,
    tasks: RoutineTaskWrite[],
    creatorId: string,
  ): Promise<{ routine: RoutineEntity; tasks: RoutineTaskEntity[] }>;
  createTask(
    routineId: string,
    write: RoutineTaskWrite,
    creatorId: string,
  ): Promise<RoutineTaskEntity>;
  // Spec 184: one transaction; the routine row is locked FIRST, then the active names and count are read, `decide` returns the
  // writes (it may throw: nothing was written) and ONE multi-row insert follows.
  createTasksLocked(
    routineId: string,
    creatorId: string,
    decide: (current: { count: number; names: string[] }) => RoutineTaskWrite[],
  ): Promise<RoutineTaskEntity[]>;
  deleteAssigneesByMember(familyId: string, userId: string): Promise<number>;
  deleteByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  // The number of tasks that went with it.
  deleteRoutine(id: string): Promise<number>;
  deleteTask(id: string): Promise<void>;
  existsRoutineName(
    owner: OwnerType,
    ownerId: string,
    name: string,
    exceptId?: string,
  ): Promise<boolean>;
  existsTaskName(routineId: string, name: string, exceptId?: string): Promise<boolean>;
  findArchivedTasks(routineId: string, limit: number): Promise<ArchivedTaskView[]>;
  // Spec 187: only the READABLE routines among `routineIds` (by `owners`) and, for each, the tasks among `taskIds`: ONE joined read.
  findLookups(params: RoutineLookupsParams): Promise<RoutineLookupsRead>;
  findRoutineById(id: string): Promise<null | RoutineEntity>;
  // Spec 187: the routine and ALL its tasks (archived included) in ONE joined read.
  findRoutineWithTasks(id: string): Promise<null | RoutineWithTasks>;
  findSummary(routineId: string): Promise<RoutineSummaryData>;
  findTaskById(taskId: string): Promise<null | RoutineTaskEntity>;
  findTasksByRoutine(routineId: string, limit: number): Promise<RoutineTaskEntity[]>;
  listPage(params: RoutineListParams): Promise<RoutineListRow[]>;
  // FR 19: the owner changes AND the moving user becomes the single assignee of every task, in one transaction.
  // Spec 185: `rooms` moves the task rooms in the SAME transaction (see RoomMoveStep); a room of another owner is always cleared.
  moveRoutine(
    id: string,
    owner: OwnerType,
    ownerId: string,
    assigneeUserId: string,
    rooms?: RoomMoveStep[],
  ): Promise<RoutineEntity>;
  // Spec 175 FR 14: one transaction; the rotation rows of the family that hold the user are locked, decided and rewritten.
  reanchorRotationsOfMember(
    familyId: string,
    userId: string,
    decide: (task: RoutineTaskEntity) => RotationOutcome,
  ): Promise<number>;
  updateRoutine(id: string, update: RoutineUpdate): Promise<RoutineEntity>;
  updateTask(id: string, update: RoutineTaskUpdate): Promise<RoutineTaskEntity>;
}
export interface RoutineListParams {
  archived: boolean;
  cursor: null | RoutineCursor;
  // One more than the page size is read to know whether a next page exists.
  limit: number;
  owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[];
}
export interface RoutineListRow extends RoutineSummaryData {
  // `lower(immutable_unaccent(name))`, the keyset key.
  routine: RoutineEntity;
  sortKey: string;
}
// Spec 185: where the tasks of one room of the old owner go when a routine changes owner.
export interface RoomMoveStep {
  fromRoomId: string;
  to:
    | { kind: 'CLEAR' }
    | { kind: 'CREATE'; room: { color: string; icon: string; name: string; position: number } }
    | { kind: 'EXISTING'; roomId: string };
}
export interface RoutineLookupsParams {
  owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[];
  routineIds: string[];
  taskIds: string[];
}
export interface RoutineLookupsRead {
  routines: { color: string; icon: string; id: string; name: string }[];
  tasks: { id: string; name: string }[];
}
export interface RoutineRotationWrite {
  anchorDate: string;
  anchorPosition: number;
  memberIds: string[];
  unit: RoutineRotationUnit;
}
export interface RoutineTaskUpdate extends Partial<RoutineTaskWrite> {
  archivedAt?: Date | null;
  // Spec 176: the assignees the client saw; the update fails with TASK_ASSIGNEES_CHANGED when they differ (order ignored).
  expectedAssigneeIds?: string[];
}
export interface RoutineTaskWrite {
  assigneeIds: string[];
  endDate: null | string;
  frequency: TaskFrequency;
  // Spec 191: undefined = no goal on create and unchanged on update; null removes it.
  goal?: null | RoutineTaskGoal;
  // Spec 185: undefined = the default (null) on create and unchanged on update.
  lastDoneBefore?: null | string;
  maintenance?: boolean | null;
  name: string;
  // Spec 185: a room that does not exist yet, created in the SAME transaction as the batch (deduplicated by name key) and used by
  // the task. Only the batch writes (`createRoutineWithTasks`, `createTasksLocked`) honor it.
  newRoom?: { color: string; icon: string; name: string };
  notes: null | string;
  roomId?: null | string;
  scheduleMode?: RoutineScheduleMode;
  // Spec 175: undefined leaves it alone on update, null switches to ASSIGNEES, an object replaces it in full.
  rotation?: null | RoutineRotationWrite;
  // Spec 182: set by the update use case when the due dates change; absent = unchanged.
  scheduleChangedOn?: string;
  startDate: string;
  // Spec 186: undefined = AUTO on create and unchanged on update; the links are written by `IRoutineStockRepository.replaceLinks`.
  stockMode?: RoutineStockMode;
  time: TaskTimeOfDay;
  // Spec 176: 1-5; absent on create = the database default (2), absent on update = unchanged.
  weight?: number;
}
export interface RoutineUpdate {
  archivedAt?: Date | null;
  color?: string;
  description?: null | string;
  icon?: string;
  name?: string;
}
export interface RoutineWithTasks {
  routine: RoutineEntity;
  tasks: { archived: boolean; id: string; name: string }[];
}
export interface RoutineWrite {
  color: string;
  description: null | string;
  icon: string;
  name: string;
  owner: OwnerType;
  ownerId: string;
}
