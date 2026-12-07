import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { OwnerPurgeInput, OwnerPurgeSchema } from '@travel/application/dto/Trip';
import { ITripPlaceCategoryRepository } from '@travel/domain/repository';

// Spec 149 section 4: the place categories of a user (account deletion) or of a deleted family go with it. Runs after
// the trip purge (the places that used them are gone). Idempotent; returns the categories deleted.
export class DeletePlaceCategoriesByOwnerUseCase implements UseCaseWithParams<
  OwnerPurgeInput,
  number
> {
  constructor(
    @Inject('ITripPlaceCategoryRepository')
    private readonly categories: ITripPlaceCategoryRepository,
  ) {}

  async execute(params: OwnerPurgeInput): Promise<number> {
    const input = validate(OwnerPurgeSchema, params);

    return this.categories.deleteByOwner({ owner: input.owner, ownerId: input.ownerId });
  }
}
