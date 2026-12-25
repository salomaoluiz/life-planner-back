import { Inject } from '@nestjs/common';

import { ReorderRoomsInput, ReorderRoomsSchema } from '@routine/application/dto/Room';
import { writableOwner } from '@routine/application/service/RoomAccess';
import { seedIfNeeded } from '@routine/application/service/RoomSeed';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { RoomView } from '@routine/domain/entity/RoutineRoomEntity';
import { IRoutineRoomRepository } from '@routine/domain/repository';
import { assertOrder } from '@routine/domain/service/RoomRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 185 FR 3: the new order lists every room of the owner exactly once; the positions are rewritten in ONE statement.
export class ReorderRoutineRoomsUseCase implements UseCaseWithParams<
  ReorderRoomsInput,
  RoomView[]
> {
  constructor(@Inject('IRoutineRoomRepository') private readonly rooms: IRoutineRoomRepository) {}

  async execute(params: ReorderRoomsInput): Promise<RoomView[]> {
    const input = validate(ReorderRoomsSchema, params);

    return withRoutineErrors(async () => {
      const owner = { owner: input.ownerType, ownerId: input.ownerId };

      writableOwner(input.accessibleOwners, owner);

      const seeded = await seedIfNeeded(this.rooms, owner.owner, owner.ownerId, input.locale);
      const current = seeded ?? (await this.rooms.list(owner.owner, owner.ownerId));

      assertOrder(
        current.map((room) => room.id),
        input.ids,
      );
      await this.rooms.reorder(owner.owner, owner.ownerId, input.ids);

      return this.rooms.list(owner.owner, owner.ownerId);
    });
  }
}
