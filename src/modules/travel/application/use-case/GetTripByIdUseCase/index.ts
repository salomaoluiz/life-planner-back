import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { GetTripInput, GetTripSchema } from '@travel/application/dto/Trip';
import { loadReadableTrip, toTripView } from '@travel/application/service/TripAccess';
import { TripView } from '@travel/domain/entity/TripEntity';
import { TripStatus } from '@travel/domain/enum';
import { ITripRepository } from '@travel/domain/repository';

// Spec 143 FR 23: 404 for a trip the caller cannot read, the suggestion computed for the caller's `today`.
export class GetTripByIdUseCase implements UseCaseWithParams<GetTripInput, TripView> {
  constructor(@Inject('ITripRepository') private readonly trips: ITripRepository) {}

  async execute(params: GetTripInput): Promise<TripView> {
    const input = validate(GetTripSchema, params);
    const trip = await loadReadableTrip(this.trips, input.accessibleOwners, input.id);
    const placeCount =
      trip.status === TripStatus.IDEA
        ? (((await this.trips.countPlaces([trip.id])) ?? {})[trip.id] ?? 0)
        : 0;

    return toTripView(trip, input.accessibleOwners, input.today, placeCount);
  }
}
