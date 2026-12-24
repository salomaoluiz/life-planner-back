import { RoomListRow, RoomRow } from '@routine/data/repository/datasource/IRoutineRoomDatasource';
import { RoomView, RoutineRoomEntity } from '@routine/domain/entity/RoutineRoomEntity';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export function toRoomEntity(row: RoomRow): RoutineRoomEntity {
  return {
    color: row.color,
    createdAt: row.created_at,
    icon: row.icon,
    id: row.id,
    name: row.name,
    owner: row.owner as OwnerType,
    ownerId: row.owner_id,
    position: row.position,
    updatedAt: row.updated_at,
  };
}
export function toRoomView(row: RoomListRow): RoomView {
  return { ...toRoomEntity(row), taskCount: row._count.tasks };
}
