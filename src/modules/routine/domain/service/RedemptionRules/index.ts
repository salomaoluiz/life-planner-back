import { RoutineErrorCode, RoutineRedemptionStatus } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';

export type ConfirmDecision = 'NOT_OPEN' | 'OK' | 'OWN_REQUEST';
export interface RedemptionLike {
  // Null once the requester's account is gone.
  requestedById: null | string;
  status: RoutineRedemptionStatus;
}

// Spec 189 FR 15: any OTHER accepted member confirms or refuses; only a REQUESTED row changes.
export function canConfirm(redemption: RedemptionLike, userId: string): ConfirmDecision {
  if (redemption.status !== RoutineRedemptionStatus.REQUESTED) {
    return 'NOT_OPEN';
  }

  return redemption.requestedById === userId ? 'OWN_REQUEST' : 'OK';
}
// Only the requester cancels, and only an open request.
export function canCancel(
  redemption: RedemptionLike,
  userId: string,
): 'NOT_OPEN' | 'NOT_REQUESTER' | 'OK' {
  if (redemption.status !== RoutineRedemptionStatus.REQUESTED) {
    return 'NOT_OPEN';
  }

  return redemption.requestedById === userId ? 'OK' : 'NOT_REQUESTER';
}
// FR 14: the request needs `available >= points`.
export function assertEnough(available: number, points: number): void {
  if (available < points) {
    throw new RoutineError(RoutineErrorCode.NOT_ENOUGH_POINTS, 'Not enough available points', {
      available,
    });
  }
}
export function assertOpen(redemption: RedemptionLike): void {
  if (redemption.status !== RoutineRedemptionStatus.REQUESTED) {
    throw new RoutineError(RoutineErrorCode.REDEMPTION_NOT_OPEN, 'The request is not open');
  }
}
