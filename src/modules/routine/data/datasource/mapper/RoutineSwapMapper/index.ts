import { toDay } from '@routine/data/datasource/mapper/RoutineTaskMapper';
import {
  OverrideRow,
  RequestRow,
} from '@routine/data/repository/datasource/IRoutineSwapDatasource';
import { RoutineSwapRequestEntity } from '@routine/domain/entity/RoutineSwapRequestEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  RoutineSwapKind,
  RoutineSwapResolution,
  RoutineSwapStatus,
  RoutineTurnOverrideSource,
} from '@routine/domain/enum';
import { OverrideWrite, SwapRequestWrite } from '@routine/domain/repository';

export function toOverrideData(write: OverrideWrite) {
  return {
    changed_at: write.changedAt,
    changed_by_id: write.changedById,
    previous_user_id: write.previousUserId,
    reason: write.reason,
    request_id: write.requestId,
    source: write.source,
    user_id: write.userId,
  };
}
export function toOverrideEntity(row: OverrideRow): RoutineTurnOverride {
  return {
    changedAt: row.changed_at,
    changedById: row.changed_by_id,
    dueDate: fromDate(row.due_date),
    previousUserId: row.previous_user_id,
    reason: row.reason,
    requestId: row.request_id,
    source: row.source as RoutineTurnOverrideSource,
    taskId: row.task_id,
    userId: row.user_id,
  };
}
export function toRequestCreate(write: SwapRequestWrite) {
  return {
    due_date: toDay(write.dueDate),
    expires_at: write.expiresAt,
    family_id: write.familyId,
    kind: write.kind,
    message: write.message,
    requester_id: write.requesterId,
    status: RoutineSwapStatus.OPEN,
    swap_due_date: write.swapDueDate === null ? null : toDay(write.swapDueDate),
    swap_task_id: write.swapTaskId,
    target_user_id: write.targetUserId,
    task_id: write.taskId,
  };
}
export function toRequestEntity(row: RequestRow): RoutineSwapRequestEntity {
  return {
    createdAt: row.created_at,
    dueDate: fromDate(row.due_date),
    expiresAt: row.expires_at,
    familyId: row.family_id,
    id: row.id,
    kind: row.kind as RoutineSwapKind,
    message: row.message,
    requesterId: row.requester_id,
    resolution: row.resolution as null | RoutineSwapResolution,
    resolvedAt: row.resolved_at,
    resolvedById: row.resolved_by_id,
    status: row.status as RoutineSwapStatus,
    swapDueDate: row.swap_due_date === null ? null : fromDate(row.swap_due_date),
    swapTaskId: row.swap_task_id,
    targetUserId: row.target_user_id,
    taskId: row.task_id,
    updatedAt: row.updated_at,
  };
}

function fromDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
