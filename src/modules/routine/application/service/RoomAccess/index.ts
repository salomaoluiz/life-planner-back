import { ForbiddenException, NotFoundException } from '@nestjs/common';

import { ensureOwnerWritable } from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess, OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineRoomEntity } from '@routine/domain/entity/RoutineRoomEntity';
import { IRoutineRoomRepository } from '@routine/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// The readable owner `ownerId` points to (a personal owner is the user id), or 403.
export function readableOwner(
  accessibleOwners: OwnerAccess[],
  ownerId: string,
  ownerType?: OwnerType,
): OwnerAccess {
  const found = accessibleOwners.find(
    (access) =>
      access.ownerId === ownerId && (ownerType === undefined || access.owner === ownerType),
  );

  if (!found) {
    throw new ForbiddenException('You cannot read this owner');
  }

  return found;
}
// 403 for an owner the caller cannot read, 422 for an archived family.
export function writableOwner(
  accessibleOwners: OwnerAccess[],
  target: Pick<OwnerAccess, 'owner' | 'ownerId'>,
): void {
  if (!hasOwnerAccess(accessibleOwners, target)) {
    throw new ForbiddenException('You cannot write to this owner');
  }

  ensureOwnerWritable(accessibleOwners, target);
}
// 404 for a room that does not exist or that the caller cannot read (never confirm other owners' ids).
export async function loadReadableRoom(
  rooms: IRoutineRoomRepository,
  accessibleOwners: OwnerAccess[],
  roomId: string,
): Promise<RoutineRoomEntity> {
  const room = await rooms.findById(roomId);

  if (!room || !hasOwnerAccess(accessibleOwners, room)) {
    throw new NotFoundException();
  }

  return room;
}
