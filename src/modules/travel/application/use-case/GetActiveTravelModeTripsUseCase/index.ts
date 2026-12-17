import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { ActiveTravelModeInput, ActiveTravelModeSchema } from '@travel/application/dto/Trip';
import { isArchived } from '@travel/application/service/TripAccess';
import { isPlannedTrip, TravelModeTrip } from '@travel/domain/entity/TripEntity';
import { ITripRepository } from '@travel/domain/repository';

export interface ActiveTravelMode {
  defaultTripId: null | string;
  trips: TravelModeTrip[];
}

// Spec 145 FR 1, 4, 5: ONE query for the IN_PROGRESS trips where the requester travels with the mode on; trips of an
// archived family are left out and the first (latest start date) is the default of the finance forms.
export class GetActiveTravelModeTripsUseCase implements UseCaseWithParams<
  ActiveTravelModeInput,
  ActiveTravelMode
> {
  constructor(@Inject('ITripRepository') private readonly trips: ITripRepository) {}

  async execute(params: ActiveTravelModeInput): Promise<ActiveTravelMode> {
    const input = validate(ActiveTravelModeSchema, params);
    const found = await this.trips.findActiveTravelModeTrips(input.userId);
    const trips = found
      .filter((trip) => !isArchived(input.accessibleOwners, trip) && isPlannedTrip(trip))
      .map(
        (trip): TravelModeTrip => ({
          color: trip.color,
          currency: trip.currency,
          endDate: trip.endDate as string,
          icon: trip.icon,
          id: trip.id,
          name: trip.name,
          startDate: trip.startDate as string,
        }),
      );

    return { defaultTripId: trips[0]?.id ?? null, trips };
  }
}
