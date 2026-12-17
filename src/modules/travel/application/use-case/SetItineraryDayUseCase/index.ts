import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { SetItineraryDayInput, SetItineraryDaySchema } from '@travel/application/dto/Itinerary';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { TripItineraryDayEntity } from '@travel/domain/entity/TripItineraryDayEntity';
import { ITripItineraryRepository, ITripRepository } from '@travel/domain/repository';
import { isDayEmpty, isDayInRange } from '@travel/domain/service/ItineraryRules';

// Spec 150 FR 2, 3: city (a destination of the trip) and title of a day inside the trip dates; both empty deletes
// the settings (`null` result).
export class SetItineraryDayUseCase implements UseCaseWithParams<
  SetItineraryDayInput,
  null | TripItineraryDayEntity
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripItineraryRepository') private readonly itinerary: ITripItineraryRepository,
  ) {}

  async execute(params: SetItineraryDayInput): Promise<null | TripItineraryDayEntity> {
    const input = validate(SetItineraryDaySchema, params);
    const loaded = await loadReadableTrip(this.trips, input.accessibleOwners, input.tripId);

    ensureOwnerWritable(input.accessibleOwners, loaded);
    const trip = requirePlanned(loaded);

    if (!isDayInRange(input.date, trip.startDate, trip.endDate)) {
      throw tripRefusal('ITINERARY_DAY_OUT_OF_RANGE', 'The day is outside the trip dates');
    }
    if (
      input.destinationId !== null &&
      !trip.destinations.some((destination) => destination.id === input.destinationId)
    ) {
      throw tripRefusal(
        'ITINERARY_DESTINATION_INVALID',
        'The city is not a destination of this trip',
      );
    }
    if (isDayEmpty(input)) {
      await this.itinerary.deleteDay(trip.id, input.date);

      return null;
    }

    return this.itinerary.upsertDay(trip.id, input.date, {
      destinationId: input.destinationId,
      title: input.title,
    });
  }
}
