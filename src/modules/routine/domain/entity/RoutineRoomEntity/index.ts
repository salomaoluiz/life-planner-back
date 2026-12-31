import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 185: a room of an owner (personal or family); tasks of the owner's routines may point to one.
export interface RoutineRoomEntity {
  color: string;
  createdAt: Date;
  icon: string;
  id: string;
  name: string;
  owner: OwnerType;
  ownerId: string;
  position: number;
  updatedAt: Date;
}
// What the reads carry for a room in use.
export interface RoomRef {
  color: string;
  icon: string;
  id: string;
  name: string;
  position: number;
}
// A room with the active tasks that use it (active tasks of active routines).
export interface RoomView extends RoutineRoomEntity {
  taskCount: number;
}
export type RoomWrite = Pick<RoutineRoomEntity, 'color' | 'icon' | 'name'>;

export function toRoomRef(room: RoomRef): RoomRef {
  return {
    color: room.color,
    icon: room.icon,
    id: room.id,
    name: room.name,
    position: room.position,
  };
}
