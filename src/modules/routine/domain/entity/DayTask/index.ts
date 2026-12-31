import { RoomRef } from '@routine/domain/entity/RoutineRoomEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// An active task with the routine fields the day list needs (the repository leaves archived ones out).
export interface DayRoutine {
  archived: boolean;
  // Spec 183: when the routine was archived (the report freezes its numbers there); absent in older fixtures.
  archivedAt?: Date | null;
  color: string;
  icon: string;
  id: string;
  name: string;
  ownerId: string;
  ownerType: OwnerType;
}
// Spec 185: `room` is the room of the task (null: no room).
export type DayTask = { room: null | RoomRef; routine: DayRoutine } & RoutineTaskEntity;
