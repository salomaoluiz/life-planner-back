import { RoutineSwapRequestEntity } from '@routine/domain/entity/RoutineSwapRequestEntity';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  RoutineSwapKind,
  RoutineSwapResolution,
  RoutineSwapStatus,
  RoutineTurnOverrideSource,
} from '@routine/domain/enum';
import { TaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';

// Spec 177: requests, dismissals and per-date overrides. Every write goes through `withTasksLock`.
export interface IRoutineSwapRepository {
  // Spec 177 FR 16-18: cancels the OPEN requests where the task is either side; returns how many.
  cancelOpenForMember(familyId: string, userId: string): Promise<number>;
  // Archiving a routine cancels the OPEN requests of every task of it.
  cancelOpenForRoutine(routineId: string, resolution: RoutineSwapResolution): Promise<number>;
  cancelOpenForTask(taskId: string, resolution: RoutineSwapResolution): Promise<number>;
  // Resolved rows older than the cutoff (and OPEN rows expired longer ago); returns how many went.
  deleteResolvedBefore(cutoff: Date): Promise<number>;
  // Overrides the task no longer supports (`isStillValid` false); returns how many were deleted.
  deleteDismissalsByUser(familyId: string, userId: string): Promise<number>;
  deleteOverridesByUser(familyId: string, userId: string): Promise<number>;
  deleteOverridesOutsideSchedule(
    taskId: string,
    isStillValid: (override: RoutineTurnOverride) => boolean,
  ): Promise<number>;
  // One UPDATE: the OPEN requests of the families whose `expires_at` is not after `now` become EXPIRED / TIME.
  expireDueForFamilies(familyIds: string[], now: Date): Promise<number>;
  // The subset of ids that are still OPEN and not expired.
  findOpenIds(ids: string[], now: Date): Promise<string[]>;
  findOverridesBetween(taskIds: string[], from: string, to: string): Promise<RoutineTurnOverride[]>;
  findOverridesForTask(taskId: string, from: string, to: string): Promise<RoutineTurnOverride[]>;
  // ONE read: the name, routine, time and weight of the tasks a request shows.
  findTaskRefs(taskIds: string[]): Promise<Map<string, SwapTaskRef>>;
  // A plain read (no lock) to learn which tasks a request touches before the locked re-read.
  findRequest(id: string): Promise<null | RoutineSwapRequestEntity>;
  // ONE joined read: the OPEN requests the user can see (sent, received, open to the family) plus the resolved ones since `since`.
  findRequestsForFamilies(input: {
    familyIds: string[];
    since: Date;
    userId: string;
  }): Promise<{ dismissed: Map<string, string[]>; requests: RoutineSwapRequestEntity[] }>;
  // Sorts the ids ascending, drops duplicates and locks the task rows (`FOR UPDATE`) before running the work.
  withTasksLock<T>(taskIds: string[], work: (tx: SwapTx) => Promise<T>): Promise<T>;
}
export interface OverrideWrite {
  changedAt: Date;
  changedById: null | string;
  dueDate: string;
  previousUserId: null | string;
  reason: null | string;
  requestId: null | string;
  source: RoutineTurnOverrideSource;
  taskId: string;
  userId: string;
}
export interface SwapRequestPatch {
  resolution: null | RoutineSwapResolution;
  resolvedAt: Date;
  resolvedById: null | string;
  status: RoutineSwapStatus;
}
export interface SwapRequestWrite {
  dueDate: string;
  expiresAt: Date;
  familyId: string;
  kind: RoutineSwapKind;
  message: null | string;
  requesterId: string;
  swapDueDate: null | string;
  swapTaskId: null | string;
  targetUserId: null | string;
  taskId: string;
}
export interface SwapTx {
  addDismissal(requestId: string, userId: string): Promise<void>;
  deleteOverride(taskId: string, dueDate: string): Promise<void>;
  dismissals(requestId: string): Promise<string[]>;
  // The OPEN requests of these tasks that the lazy expiry would close (`expires_at <= now`) become EXPIRED / TIME.
  expireDue(taskIds: string[], now: Date): Promise<number>;
  findOverride(taskId: string, dueDate: string): Promise<null | RoutineTurnOverride>;
  findRequest(id: string): Promise<null | RoutineSwapRequestEntity>;
  insertRequest(write: SwapRequestWrite): Promise<RoutineSwapRequestEntity>;
  markState(taskId: string, dueDate: string): Promise<null | RoutineTaskMarkEntity>;
  // The OPEN requests with the occurrence as the main or the swap side.
  openRequestsOn(taskId: string, dueDate: string): Promise<RoutineSwapRequestEntity[]>;
  resolveRequest(id: string, patch: SwapRequestPatch): Promise<RoutineSwapRequestEntity>;
  upsertOverride(write: OverrideWrite): Promise<RoutineTurnOverride>;
}
// What a request shows of one of its occurrences besides the date.
export interface SwapTaskRef {
  routineId: string;
  routineName: string;
  taskId: string;
  taskName: string;
  time: TaskTimeOfDay;
  weight: number;
}
