import { ROUTINE_ROOM_LIMITS, RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { nameKey } from '@routine/domain/service/RoutineRules';

export interface RoomLite {
  color: string;
  icon: string;
  id: string;
  name: string;
}
export type RoomMoveEntry =
  | { clear: true }
  | { create: { color: string; icon: string; name: string } }
  | { familyRoomId: string };
export interface RoomMovePlan {
  // Rooms of the personal owner that are used by the moved tasks, by room id.
  map: Map<string, RoomMoveEntry>;
  // How many used rooms could not be carried (the family is at the limit).
  cleared: number;
}

const COLOR = /^#[0-9A-Fa-f]{6}$/;

// The boundary (Zod) answers a 400 first; these are the rules the use cases rely on.
export function assertColor(color: string): string {
  if (!COLOR.test(color)) {
    throw new Error('The room color is #RRGGBB');
  }

  return color;
}
// The rooms of the owner, in the order of `ids`, each exactly once.
export function assertOrder(currentIds: string[], ids: string[]): void {
  const same =
    ids.length === currentIds.length &&
    new Set(ids).size === ids.length &&
    ids.every((id) => currentIds.includes(id));

  if (!same) {
    throw new RoutineError(
      RoutineErrorCode.ROOM_ORDER_INVALID,
      'The order must list every room of the owner exactly once',
    );
  }
}
export function assertRoomLimit(count: number): void {
  if (count >= ROUTINE_ROOM_LIMITS.rooms) {
    throw new RoutineError(RoutineErrorCode.ROOM_LIMIT, 'Too many rooms', {
      limit: String(ROUTINE_ROOM_LIMITS.rooms),
    });
  }
}
export function assertRoomName(name: string): string {
  const trimmed = name.trim();

  if (trimmed.length < 1 || trimmed.length > ROUTINE_ROOM_LIMITS.nameLength) {
    throw new Error('The room name has 1 to 40 characters');
  }

  return trimmed;
}
export function nextPosition(rooms: { position: number }[]): number {
  return rooms.reduce((max, room) => Math.max(max, room.position), -1) + 1;
}
// FR 24: the used rooms of a routine that changes owner. A room the new owner has under the same name key is reused, an unmatched
// one is created while the new owner stays under the limit, else the tasks lose the room. Rooms nobody uses are not carried.
export function planOwnerMove(input: {
  familyRooms: RoomLite[];
  limit?: number;
  personalRooms: RoomLite[];
  usedRoomIds: string[];
}): RoomMovePlan {
  const limit = input.limit ?? ROUTINE_ROOM_LIMITS.rooms;
  const byKey = new Map(input.familyRooms.map((room) => [nameKey(room.name), room]));
  const used = new Set(input.usedRoomIds);
  const map = new Map<string, RoomMoveEntry>();
  let total = input.familyRooms.length;
  let cleared = 0;

  for (const room of input.personalRooms) {
    if (!used.has(room.id)) {
      continue;
    }

    const match = byKey.get(nameKey(room.name));

    if (match) {
      map.set(room.id, { familyRoomId: match.id });
    } else if (total < limit) {
      map.set(room.id, { create: { color: room.color, icon: room.icon, name: room.name } });
      total += 1;
    } else {
      map.set(room.id, { clear: true });
      cleared += 1;
    }
  }

  return { cleared, map };
}
export function resolveRoomByName<T extends { name: string }>(
  rooms: T[],
  name: string,
): T | undefined {
  const key = nameKey(name);

  return rooms.find((room) => nameKey(room.name) === key);
}
