import { Inject } from '@nestjs/common';

import { OwnerPurgeInput, OwnerPurgeSchema } from '@routine/application/dto/Routine';
import { IRoutineRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 173 section 4: the routines of a user (account deletion) or of a deleted family go with it; tasks and
// assignees cascade. Idempotent; returns the routines deleted.
export class DeleteRoutinesByOwnerUseCase implements UseCaseWithParams<OwnerPurgeInput, number> {
  constructor(@Inject('IRoutineRepository') private readonly routines: IRoutineRepository) {}

  async execute(params: OwnerPurgeInput): Promise<number> {
    const input = validate(OwnerPurgeSchema, params);

    return this.routines.deleteByOwner(input.owner, input.ownerId);
  }
}
