import { TripGroupInfo, TripLinkRefusal } from '@finance/domain/entity/TripLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface TripLinkActor {
  userId: string;
}
export interface TripLinkTarget {
  owner: OwnerType;
  ownerId: string;
}

// Spec 144 section 4: a personal trip links only its owner's personal rows; a family trip links the family's rows and the
// acting user's own personal rows, never another member's.
export function isOwnerLinkable(
  trip: TripLinkTarget,
  actor: TripLinkActor,
  row: TripLinkTarget,
): boolean {
  if (trip.owner === OwnerType.USER) {
    return (
      row.owner === OwnerType.USER && row.ownerId === trip.ownerId && actor.userId === trip.ownerId
    );
  }

  if (row.owner === OwnerType.FAMILY) {
    return row.ownerId === trip.ownerId;
  }

  return row.owner === OwnerType.USER && row.ownerId === actor.userId;
}

// Rule 5, in the order the spec lists the reasons; null when the group can be linked.
export function linkRefusal(
  trip: TripLinkTarget,
  actor: TripLinkActor,
  group: TripGroupInfo,
): null | TripLinkRefusal {
  if (group.tripId !== null) {
    return TripLinkRefusal.ALREADY_IN_TRIP;
  }
  if (group.stockPurchase) {
    return TripLinkRefusal.STOCK_PURCHASE;
  }
  if (group.externallyLocked) {
    return TripLinkRefusal.EXTERNALLY_LOCKED;
  }
  if (group.systemRow) {
    return TripLinkRefusal.SYSTEM_ROW;
  }
  if (!isOwnerLinkable(trip, actor, group)) {
    return TripLinkRefusal.OWNER_NOT_ALLOWED;
  }

  return null;
}

// Who can unlink: family rows any member, a personal row only its owner.
export function canUnlinkRow(actor: TripLinkActor, row: TripLinkTarget): boolean {
  return row.owner === OwnerType.FAMILY || row.ownerId === actor.userId;
}
// Who sees the details (account, card, tags, notes): readers of that owner.
export function canReadRow(
  actor: TripLinkActor,
  readable: TripLinkTarget[],
  row: TripLinkTarget,
): boolean {
  if (row.owner === OwnerType.USER) {
    return row.ownerId === actor.userId;
  }

  return readable.some((access) => access.owner === row.owner && access.ownerId === row.ownerId);
}
