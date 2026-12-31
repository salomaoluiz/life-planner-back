import { Inject } from '@nestjs/common';

import { ListRoomsInput, ListRoomsSchema } from '@routine/application/dto/Room';
import { readableOwner } from '@routine/application/service/RoomAccess';
import { seedIfNeeded } from '@routine/application/service/RoomSeed';
import { RoomView } from '@routine/domain/entity/RoutineRoomEntity';
import { IRoutineRoomRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface RoomList {
  items: RoomView[];
  readOnly: boolean;
}

// Spec 185 FR 1-2: the rooms of an owner, ordered; the first read of a writable owner seeds the 7 suggested rooms (once: deleting
// every room never reseeds). An archived family reads what it has and is never seeded.
export class ListRoutineRoomsUseCase implements UseCaseWithParams<ListRoomsInput, RoomList> {
  constructor(@Inject('IRoutineRoomRepository') private readonly rooms: IRoutineRoomRepository) {}

  async execute(params: ListRoomsInput): Promise<RoomList> {
    const input = validate(ListRoomsSchema, params);
    const access = readableOwner(input.accessibleOwners, input.ownerId, input.ownerType);
    const readOnly = access.archived === true;
    const seeded = readOnly
      ? null
      : await seedIfNeeded(this.rooms, access.owner, access.ownerId, input.locale);

    return {
      items: seeded ?? (await this.rooms.list(access.owner, access.ownerId)),
      readOnly,
    };
  }
}
