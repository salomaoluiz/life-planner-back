import { RoomView } from '@routine/domain/entity/RoutineRoomEntity';
import { IRoutineRoomRepository } from '@routine/domain/repository';
import { roomPresets } from '@routine/domain/service/RoomPresets';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 185 FR 2: the 7 suggested rooms are created once per owner. Returns the rooms when THIS call (or the concurrent first reader it
// lost to) seeded them, and null when the owner was already seeded (the caller reads the list itself). Deleting every room never reseeds.
export async function seedIfNeeded(
  rooms: IRoutineRoomRepository,
  owner: OwnerType,
  ownerId: string,
  locale?: string,
): Promise<null | RoomView[]> {
  if ((await rooms.findSeed(owner, ownerId)) !== null) {
    return null;
  }

  const writes = roomPresets(locale).map(({ color, icon, name }) => ({ color, icon, name }));

  return rooms.seed(owner, ownerId, writes);
}
