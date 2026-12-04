import { ForbiddenException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { GuestSuggestionsInput, GuestSuggestionsSchema } from '@travel/application/dto/Trip';
import { GUEST_SUGGESTIONS_LIMIT } from '@travel/domain/enum';
import { ITripRepository } from '@travel/domain/repository';
import { normalizeText } from '@travel/domain/service/TripRules';

// Spec 143 FR 17: up to 10 distinct guest names used in other trips of the same owner, by prefix, most recent first.
export class GetGuestSuggestionsUseCase implements UseCaseWithParams<
  GuestSuggestionsInput,
  string[]
> {
  constructor(@Inject('ITripRepository') private readonly trips: ITripRepository) {}

  async execute(params: GuestSuggestionsInput): Promise<string[]> {
    const input = validate(GuestSuggestionsSchema, params);
    const access = input.accessibleOwners.find((item) => item.ownerId === input.ownerId);

    if (!access) {
      throw new ForbiddenException('You cannot read this owner');
    }

    return this.trips.findGuestNames(
      access.owner,
      access.ownerId,
      normalizeText(input.q),
      GUEST_SUGGESTIONS_LIMIT,
    );
  }
}
