import { Prisma } from '@db/client';
import { RoomWrite } from '@routine/domain/entity/RoutineRoomEntity';
import { RoomCreate } from '@routine/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface IRoutineRoomDatasource {
  countByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  countTasksUsing(roomId: string): Promise<number>;
  create(write: RoomCreate): Promise<RoomRow>;
  delete(id: string): Promise<void>;
  deleteByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  existsName(owner: OwnerType, ownerId: string, name: string, exceptId?: string): Promise<boolean>;
  findById(id: string): Promise<null | RoomRow>;
  findByOwner(owner: OwnerType, ownerId: string): Promise<RoomRow[]>;
  findSeed(owner: OwnerType, ownerId: string): Promise<Date | null>;
  list(owner: OwnerType, ownerId: string): Promise<RoomListRow[]>;
  reorder(owner: OwnerType, ownerId: string, ids: string[]): Promise<void>;
  seed(owner: OwnerType, ownerId: string, rooms: RoomWrite[]): Promise<RoomListRow[]>;
  update(id: string, input: Partial<RoomWrite>): Promise<RoomRow>;
}
// Active tasks of active routines (the filter is part of the datasource read).
export const ROOM_LIST_INCLUDE = {
  _count: {
    select: { tasks: { where: { archived_at: null, routine: { archived_at: null } } } },
  },
} satisfies Prisma.RoutineRoomInclude;
export type RoomListRow = Prisma.RoutineRoomGetPayload<{ include: typeof ROOM_LIST_INCLUDE }>;
export type RoomRow = Prisma.RoutineRoomGetPayload<object>;
