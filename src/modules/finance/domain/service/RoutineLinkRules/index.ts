import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { RoutineGroupInfo, RoutineLinkRefusal } from '@finance/domain/entity/RoutineLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface RoutineLinkActor {
  userId: string;
}
export interface RoutineLinkTarget {
  owner: OwnerType;
  ownerId: string;
}

// Spec 187 section 4 (same as 144): a personal routine links only its owner's personal rows; a family routine links the
// family's rows and the acting user's own personal rows, never another member's.
export function isOwnerLinkable(
  routine: RoutineLinkTarget,
  actor: RoutineLinkActor,
  row: RoutineLinkTarget,
): boolean {
  if (routine.owner === OwnerType.USER) {
    return (
      row.owner === OwnerType.USER &&
      row.ownerId === routine.ownerId &&
      actor.userId === routine.ownerId
    );
  }

  if (row.owner === OwnerType.FAMILY) {
    return row.ownerId === routine.ownerId;
  }

  return row.owner === OwnerType.USER && row.ownerId === actor.userId;
}

// In the order the spec lists the reasons; null when the group can be linked. A group already linked to another
// routine is NOT refused: it moves.
export function linkRefusal(
  routine: RoutineLinkTarget,
  actor: RoutineLinkActor,
  group: RoutineGroupInfo,
): null | RoutineLinkRefusal {
  if (group.systemRow) {
    return RoutineLinkRefusal.SYSTEM_ROW;
  }
  if (group.transfer) {
    return RoutineLinkRefusal.TRANSFER;
  }
  if (group.stockPurchase) {
    return RoutineLinkRefusal.STOCK_PURCHASE;
  }
  if (group.externallyLocked) {
    return RoutineLinkRefusal.EXTERNALLY_LOCKED;
  }
  if (group.managed === true) {
    return RoutineLinkRefusal.MANAGED_BY_ROUTINE;
  }
  if (!isOwnerLinkable(routine, actor, group)) {
    return RoutineLinkRefusal.OWNER_NOT_ALLOWED;
  }

  return null;
}

// Who can unlink: family rows any member who can edit; a personal row only its owner.
export function canUnlinkRow(actor: RoutineLinkActor, row: RoutineLinkTarget): boolean {
  return row.owner === OwnerType.FAMILY || row.ownerId === actor.userId;
}
// Who opens the row: readers of that owner; another member's personal row never.
export function canOpenRow(
  actor: RoutineLinkActor,
  readable: OwnerAccess[],
  row: RoutineLinkTarget,
): boolean {
  if (row.owner === OwnerType.USER) {
    return row.ownerId === actor.userId;
  }

  return readable.some((access) => access.owner === row.owner && access.ownerId === row.ownerId);
}

// FR 14: a row "happened" when it is dated up to today and is paid (account row) or not projected (card row).
export function hasHappened(row: {
  date: string;
  isCardRow: boolean;
  paid: boolean;
  projected: boolean;
  today: string;
}): boolean {
  if (row.date > row.today) {
    return false;
  }

  return row.isCardRow ? !row.projected : row.paid;
}
