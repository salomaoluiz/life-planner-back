import { UseCaseWithParams } from '@shared/application/use-case/types';
import { requirePlanned } from '@travel/application/service/TripAccess';
import { PlannedTrip, TripEntity } from '@travel/domain/entity/TripEntity';

export interface EnsureTripNotIdeaInput {
  trip: TripEntity;
}

// Spec 164 FR 22: every travel route that needs dates or belongs to a planned trip answers 422 TRIP_IS_IDEA.
// The API services call this right after reading the trip, so no extra query is made.
export class EnsureTripNotIdeaUseCase implements UseCaseWithParams<
  EnsureTripNotIdeaInput,
  PlannedTrip
> {
  async execute(params: EnsureTripNotIdeaInput): Promise<PlannedTrip> {
    return requirePlanned(params.trip);
  }
}
