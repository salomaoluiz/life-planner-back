import { RoutineMarkStatus, RoutineSkipReasonKey } from '@routine/domain/enum';

// Spec 182: the four scalar columns the history numbers need.
export type MarkLite = Pick<RoutineTaskMarkEntity, 'doneOn' | 'dueDate' | 'status' | 'taskId'>;
// Spec 174: one row per task and due date; dates are `YYYY-MM-DD`.
export interface RoutineTaskMarkEntity {
  doneById: null | string;
  doneOn: string;
  dueDate: string;
  id: string;
  markedAt: Date;
  markedById: null | string;
  skipReason: null | string;
  skipReasonKey: null | RoutineSkipReasonKey;
  status: RoutineMarkStatus;
  taskId: string;
  turnUserId: null | string;
  weight: null | number;
}
