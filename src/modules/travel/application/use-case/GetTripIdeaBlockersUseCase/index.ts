import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { GetTripIdeaBlockersInput, GetTripIdeaBlockersSchema } from '@travel/application/dto/Trip';
import { TripIdeaBlockerKind } from '@travel/domain/enum';
import { ITripRepository } from '@travel/domain/repository';
import { buildIdeaBlockers, TripIdeaBlockersResult } from '@travel/domain/service/TripIdeaBlockers';

// Spec 164 FR 18: what blocks a trip from going back to an idea. Finance rows are counted by the API layer
// (`CountTripRowsUseCase`) and passed in; travel counts come from the repository in the same open transaction.
export class GetTripIdeaBlockersUseCase implements UseCaseWithParams<
  GetTripIdeaBlockersInput,
  TripIdeaBlockersResult
> {
  constructor(@Inject('ITripRepository') private readonly trips: ITripRepository) {}

  async execute(params: GetTripIdeaBlockersInput): Promise<TripIdeaBlockersResult> {
    const input = validate(GetTripIdeaBlockersSchema, params);
    const counts = await this.trips.countIdeaBlockers(input.tripId);

    return buildIdeaBlockers({
      ...counts,
      [TripIdeaBlockerKind.EXPENSES]: input.expenses,
    });
  }
}
