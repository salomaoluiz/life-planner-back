import { Inject } from '@nestjs/common';

import { OwnerPurgeInput, OwnerPurgeSchema } from '@routine/application/dto/Routine';
import { IRoutineRepository, IRoutineRoomRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 173 section 4: the routines of a user (account deletion) or of a deleted family go with it; tasks and
// assignees cascade. Idempotent; returns the routines deleted. Spec 185: the owner's rooms and the seed record go after the
// routines, so the `SET NULL` of the task foreign key never fires row by row.
export class DeleteRoutinesByOwnerUseCase implements UseCaseWithParams<OwnerPurgeInput, number> {
  constructor(
    @Inject('IRoutineRepository') private readonly routines: IRoutineRepository,
    @Inject('IRoutineRoomRepository') private readonly rooms: IRoutineRoomRepository,
  ) {}

  async execute(params: OwnerPurgeInput): Promise<number> {
    const input = validate(OwnerPurgeSchema, params);
    const deleted = await this.routines.deleteByOwner(input.owner, input.ownerId);

    await this.rooms.deleteByOwner(input.owner, input.ownerId);

    return deleted;
  }
}
