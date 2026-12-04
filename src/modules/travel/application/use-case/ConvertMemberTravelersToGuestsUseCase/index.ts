import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { ConvertMembersInput, ConvertMembersSchema } from '@travel/application/dto/Trip';
import { ITripRepository } from '@travel/domain/repository';

// Spec 143 section 4: a member that leaves (or is removed from, or deletes the account in) a family stays on its trips
// as a guest with their current name; the traveler id is kept. Idempotent; returns the rows converted.
export class ConvertMemberTravelersToGuestsUseCase implements UseCaseWithParams<
  ConvertMembersInput,
  number
> {
  constructor(@Inject('ITripRepository') private readonly trips: ITripRepository) {}

  async execute(params: ConvertMembersInput): Promise<number> {
    const input = validate(ConvertMembersSchema, params);

    return this.trips.convertMembersToGuests(input.userId, input.familyId);
  }
}
