import { Inject } from '@nestjs/common';

import { DeleteRoomInput, DeleteRoomSchema } from '@routine/application/dto/Room';
import { loadReadableRoom, writableOwner } from '@routine/application/service/RoomAccess';
import { IRoutineRoomRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 185 FR 3: the tasks keep existing with no room (FK SET NULL); the count shown in the confirmation is `taskCount` of the list.
export class DeleteRoutineRoomUseCase implements UseCaseWithParams<DeleteRoomInput, void> {
  constructor(@Inject('IRoutineRoomRepository') private readonly rooms: IRoutineRoomRepository) {}

  async execute(params: DeleteRoomInput): Promise<void> {
    const input = validate(DeleteRoomSchema, params);
    const room = await loadReadableRoom(this.rooms, input.accessibleOwners, input.roomId);

    writableOwner(input.accessibleOwners, room);
    await this.rooms.delete(room.id);
  }
}
