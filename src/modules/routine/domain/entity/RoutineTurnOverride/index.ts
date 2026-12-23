import { RoutineTurnOverrideSource } from '@routine/domain/enum';

// Spec 177 FR 4: the owner of one occurrence changed for that date only (one row per task and due date).
export interface RoutineTurnOverride {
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
