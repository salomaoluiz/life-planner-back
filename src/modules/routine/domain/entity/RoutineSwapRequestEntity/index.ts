import { RoutineSwapKind, RoutineSwapResolution, RoutineSwapStatus } from '@routine/domain/enum';

// Spec 177: a request to take (PASS) or swap (SWAP) one occurrence; dates are `YYYY-MM-DD`.
export interface RoutineSwapRequestEntity {
  createdAt: Date;
  dueDate: string;
  expiresAt: Date;
  familyId: string;
  id: string;
  kind: RoutineSwapKind;
  message: null | string;
  // Null once the requester left.
  requesterId: null | string;
  resolution: null | RoutineSwapResolution;
  resolvedAt: Date | null;
  resolvedById: null | string;
  status: RoutineSwapStatus;
  swapDueDate: null | string;
  swapTaskId: null | string;
  // Null = open to the family (PASS) or the target left.
  targetUserId: null | string;
  taskId: string;
  updatedAt: Date;
}
