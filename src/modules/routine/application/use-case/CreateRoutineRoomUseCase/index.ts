import { Inject } from '@nestjs/common';

import { CreateRoomInput, CreateRoomSchema } from '@routine/application/dto/Room';
import { writableOwner } from '@routine/application/service/RoomAccess';
import { seedIfNeeded } from '@routine/application/service/RoomSeed';
import { assertIcon, withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { RoomView } from '@routine/domain/entity/RoutineRoomEntity';
import { RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutineRoomRepository } from '@routine/domain/repository';
import { assertRoomLimit, nextPosition } from '@routine/domain/service/RoomRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 185 FR 3-4: a room of an owner the caller writes. Seeds first (a first room never hides the suggestions), the name is unique by
// the 173 name key, 50 rooms at most, the new room goes last.
export class CreateRoutineRoomUseCase implements UseCaseWithParams<CreateRoomInput, RoomView> {
  constructor(@Inject('IRoutineRoomRepository') private readonly rooms: IRoutineRoomRepository) {}

  async execute(params: CreateRoomInput): Promise<RoomView> {
    const input = validate(CreateRoomSchema, params);

    return withRoutineErrors(async () => {
      const owner = { owner: input.ownerType, ownerId: input.ownerId };

      writableOwner(input.accessibleOwners, owner);
      assertIcon(input.icon, input.iconCatalog);

      const seeded = await seedIfNeeded(this.rooms, owner.owner, owner.ownerId, input.locale);
      const current = seeded ?? (await this.rooms.list(owner.owner, owner.ownerId));

      if (await this.rooms.existsName(owner.owner, owner.ownerId, input.name)) {
        throw new RoutineError(RoutineErrorCode.ROOM_NAME_TAKEN, 'A room with this name exists');
      }

      assertRoomLimit(current.length);

      const created = await this.rooms.create({
        color: input.color,
        icon: input.icon,
        name: input.name,
        owner: owner.owner,
        ownerId: owner.ownerId,
        position: nextPosition(current),
      });

      return { ...created, taskCount: 0 };
    });
  }
}
