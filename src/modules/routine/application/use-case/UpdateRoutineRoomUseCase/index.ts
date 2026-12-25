import { Inject } from '@nestjs/common';

import { UpdateRoomInput, UpdateRoomSchema } from '@routine/application/dto/Room';
import { loadReadableRoom, writableOwner } from '@routine/application/service/RoomAccess';
import { assertIcon, withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { RoomView } from '@routine/domain/entity/RoutineRoomEntity';
import { RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutineRoomRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 185 FR 3: rename or recolor a room (any subset); the name stays unique by the name key.
export class UpdateRoutineRoomUseCase implements UseCaseWithParams<UpdateRoomInput, RoomView> {
  constructor(@Inject('IRoutineRoomRepository') private readonly rooms: IRoutineRoomRepository) {}

  async execute(params: UpdateRoomInput): Promise<RoomView> {
    const input = validate(UpdateRoomSchema, params);

    return withRoutineErrors(async () => {
      const room = await loadReadableRoom(this.rooms, input.accessibleOwners, input.roomId);

      writableOwner(input.accessibleOwners, room);
      assertIcon(input.icon, input.iconCatalog);

      if (
        input.name !== undefined &&
        (await this.rooms.existsName(room.owner, room.ownerId, input.name, room.id))
      ) {
        throw new RoutineError(RoutineErrorCode.ROOM_NAME_TAKEN, 'A room with this name exists');
      }

      const updated = await this.rooms.update(room.id, {
        color: input.color,
        icon: input.icon,
        name: input.name,
      });

      return { ...updated, taskCount: await this.rooms.countTasksUsing(room.id) };
    });
  }
}
