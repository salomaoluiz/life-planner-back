import { toDay } from '@routine/data/datasource/mapper/RoutineTaskMapper';
import {
  FloatingMarkRow,
  MarkRow,
} from '@routine/data/repository/datasource/IRoutineMarkDatasource';
import { FloatingMark, RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineMarkStatus, RoutineSkipReasonKey } from '@routine/domain/enum';
import { RoutineMarkWrite } from '@routine/domain/repository';

function fromDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

// Every column a write sets, so a replace clears what the new status does not keep.
export function toMarkData(write: RoutineMarkWrite) {
  return {
    done_by_id: write.doneById,
    done_on: toDay(write.doneOn),
    marked_at: write.markedAt,
    marked_by_id: write.markedById,
    note: write.note ?? null,
    skip_reason: write.skipReason,
    skip_reason_key: write.skipReasonKey,
    status: write.status,
    // Spec 186: undefined leaves the stored gesture alone (a DONE -> DONE re-PUT keeps it), null clears it.
    // Spec 188: undefined leaves the stored row alone, null clears it.
    ...(write.expenseRowId === undefined ? {} : { expense_row_id: write.expenseRowId }),
    ...(write.stockGestureId === undefined ? {} : { stock_gesture_id: write.stockGestureId }),
    // Spec 189: a replace always writes the points (null for SKIPPED, personal and switch-off marks).
    points: write.points ?? null,
    weight: write.weight,
  };
}
// Spec 185: a latest-mark row from the raw statements (`closed_since_rotation` is a scalar column of that statement).
export function toFloatingMark(row: FloatingMarkRow): FloatingMark {
  return { ...toMarkEntity(row), closedSinceRotation: row.closed_since_rotation ?? 0 };
}
export function toMarkEntity(row: MarkRow): RoutineTaskMarkEntity {
  return {
    doneById: row.done_by_id,
    doneOn: fromDate(row.done_on),
    dueDate: fromDate(row.due_date),
    expenseRowId: row.expense_row_id,
    id: row.id,
    markedAt: row.marked_at,
    markedById: row.marked_by_id,
    note: row.note,
    points: row.points,
    skipReason: row.skip_reason,
    skipReasonKey: row.skip_reason_key as null | RoutineSkipReasonKey,
    status: row.status as RoutineMarkStatus,
    stockGestureId: row.stock_gesture_id,
    taskId: row.task_id,
    turnUserId: row.turn_user_id,
    weight: row.weight,
  };
}
