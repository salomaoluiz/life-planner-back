import { RoutineMarkStatus, RoutineSkipReasonKey } from '@routine/domain/enum';

// Spec 182: the four scalar columns the history numbers need.
export type MarkLite = Pick<RoutineTaskMarkEntity, 'doneOn' | 'dueDate' | 'status' | 'taskId'>;
// Spec 183: the seven scalar columns the report needs (no notes, no skip reason, no audit columns).
export type ReportMark = Pick<
  RoutineTaskMarkEntity,
  'doneById' | 'doneOn' | 'dueDate' | 'status' | 'taskId' | 'turnUserId' | 'weight'
>;
// Spec 185: a latest-mark row also carries how many marks of the task are on or after the rotation anchor (0 without rotation).
export type FloatingMark = { closedSinceRotation: number } & RoutineTaskMarkEntity;
// Spec 174: one row per task and due date; dates are `YYYY-MM-DD`.
export interface RoutineTaskMarkEntity {
  doneById: null | string;
  doneOn: string;
  dueDate: string;
  id: string;
  markedAt: Date;
  markedById: null | string;
  // Spec 185: optional note of a DONE mark.
  note: null | string;
  // Spec 189: the points this DONE mark earned its done_by (null: none).
  points: null | number;
  skipReason: null | string;
  skipReasonKey: null | RoutineSkipReasonKey;
  // Spec 188: the finance row this DONE created from the task expense plan (null: none), undo deletes only it.
  expenseRowId: null | string;
  // Spec 186: gesture of the stock movements the mark wrote (null: none), revert deletes by it.
  status: RoutineMarkStatus;
  stockGestureId: null | string;
  taskId: string;
  turnUserId: null | string;
  weight: null | number;
}
