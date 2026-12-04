import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { OwnerPurgeInput, OwnerPurgeSchema } from '@travel/application/dto/Trip';
import { ITripRepository } from '@travel/domain/repository';

// Spec 143 section 4: the trips of a user (account deletion) or of a deleted family go with it. Idempotent; returns
// the trips deleted.
export class DeleteTripsByOwnerUseCase implements UseCaseWithParams<OwnerPurgeInput, number> {
  constructor(@Inject('ITripRepository') private readonly trips: ITripRepository) {}

  async execute(params: OwnerPurgeInput): Promise<number> {
    const input = validate(OwnerPurgeSchema, params);

    return this.trips.deleteByOwner(input.owner, input.ownerId);
  }
}
