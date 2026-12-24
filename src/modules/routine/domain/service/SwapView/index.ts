import { RoutineSwapRequestEntity } from '@routine/domain/entity/RoutineSwapRequestEntity';
import { RoutineSwapStatus } from '@routine/domain/enum';
import { effectiveStatus } from '@routine/domain/service/SwapExpiry';
import { eligibleRecipients } from '@routine/domain/service/SwapRules';

// Spec 177 FR 13, 20: what a viewer sees of a request. All pure, from the rows and the clock.

// An OPEN, not expired request the viewer can accept or refuse: they are the target, or it is open to the family and
// they did not dismiss it. The requester never sees their own request as incoming.
export function isIncoming(
  request: RoutineSwapRequestEntity,
  input: { dismissedBy: string[]; now: Date; viewerId: string },
): boolean {
  const { dismissedBy, now, viewerId } = input;

  if (
    effectiveStatus(request, now) !== RoutineSwapStatus.OPEN ||
    request.requesterId === viewerId
  ) {
    return false;
  }

  if (request.targetUserId !== null) {
    return request.targetUserId === viewerId;
  }

  return !dismissedBy.includes(viewerId);
}
// Spec 181: the incoming requests of the viewer (the number of the Today badge and of the Home line): the family is not archived
// and the request passes `isIncoming` with the viewer's own dismissals.
export function countIncoming(
  requests: RoutineSwapRequestEntity[],
  input: {
    archivedFamilyIds: ReadonlySet<string>;
    dismissed: ReadonlyMap<string, string[]>;
    now: Date;
    viewerId: string;
  },
): number {
  const { archivedFamilyIds, dismissed, now, viewerId } = input;

  return requests.filter(
    (request) =>
      !archivedFamilyIds.has(request.familyId) &&
      isIncoming(request, { dismissedBy: dismissed.get(request.id) ?? [], now, viewerId }),
  ).length;
}
// "Nobody accepted yet": an OPEN request open to the family that every eligible member dismissed.
export function nobodyLeft(
  request: RoutineSwapRequestEntity,
  input: { dismissedBy: string[]; memberIds: string[] },
): boolean {
  if (request.status !== RoutineSwapStatus.OPEN || request.targetUserId !== null) {
    return false;
  }

  const eligible = eligibleRecipients({
    memberIds: input.memberIds,
    requesterId: request.requesterId ?? '',
    targetUserId: null,
  });

  return eligible.every((id) => input.dismissedBy.includes(id));
}
