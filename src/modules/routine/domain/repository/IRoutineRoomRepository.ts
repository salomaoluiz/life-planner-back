import { RoomView, RoomWrite, RoutineRoomEntity } from '@routine/domain/entity/RoutineRoomEntity';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 185: the rooms of an owner (personal or family).
export interface IRoutineRoomRepository {
  countByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  // The rooms of the tasks of active routines use it: the count of ACTIVE tasks of active routines.
  countTasksUsing(roomId: string): Promise<number>;
  // P2002 on the name key answers ROOM_NAME_TAKEN.
  create(write: RoomCreate): Promise<RoutineRoomEntity>;
  delete(id: string): Promise<void>;
  // Idempotent: removes the rooms and the seed record of the owner (the tasks keep existing with no room); returns the rooms removed.
  deleteByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  existsName(owner: OwnerType, ownerId: string, name: string, exceptId?: string): Promise<boolean>;
  findById(id: string): Promise<null | RoutineRoomEntity>;
  // The rooms of the owner whose name key is one of `names` (ONE read of at most 50 rows).
  findByNames(owner: OwnerType, ownerId: string, names: string[]): Promise<RoutineRoomEntity[]>;
  // When the default rooms were seeded for the owner; null before the first read.
  findSeed(owner: OwnerType, ownerId: string): Promise<Date | null>;
  // Ordered by position then id, with the count of ACTIVE tasks of active routines, in ONE read.
  list(owner: OwnerType, ownerId: string): Promise<RoomView[]>;
  // ONE raw UPDATE ... FROM (VALUES ...): the positions become 0..n-1 in the order of `ids` (never a nested write).
  reorder(owner: OwnerType, ownerId: string, ids: string[]): Promise<void>;
  // ONE transaction, idempotent under concurrency: the seed record is inserted with ON CONFLICT DO NOTHING; only the writer that
  // inserted it creates the rooms. Returns the rooms of the owner either way.
  seed(owner: OwnerType, ownerId: string, rooms: RoomWrite[]): Promise<RoomView[]>;
  update(id: string, input: Partial<RoomWrite>): Promise<RoutineRoomEntity>;
}
export interface RoomCreate extends RoomWrite {
  owner: OwnerType;
  ownerId: string;
  position: number;
}
