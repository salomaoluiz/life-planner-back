import { ConflictException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  CreateTripCalendarFeedInput,
  CreateTripCalendarFeedSchema,
} from '@travel/application/dto/Calendar';
import { loadReadableTrip, requirePlanned } from '@travel/application/service/TripAccess';
import { TripCalendarFeedEntity } from '@travel/domain/entity/TripCalendarFeedEntity';
import { ITripCalendarFeedRepository, ITripRepository } from '@travel/domain/repository';
import { DEFAULT_CALENDAR_LOCALE } from '@travel/domain/service/TripCalendarLabels';

// Spec 153 FR 10: one link per (trip, user), `version = 1`. Archived families may create one (it writes no trip data).
export class CreateTripCalendarFeedUseCase implements UseCaseWithParams<
  CreateTripCalendarFeedInput,
  TripCalendarFeedEntity
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripCalendarFeedRepository') private readonly feeds: ITripCalendarFeedRepository,
  ) {}

  async execute(params: CreateTripCalendarFeedInput): Promise<TripCalendarFeedEntity> {
    const input = validate(CreateTripCalendarFeedSchema, params);
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.tripId),
    );

    if (await this.feeds.findByTripAndUser(trip.id, input.userId)) {
      throw new ConflictException({
        code: 'CALENDAR_FEED_EXISTS',
        message: 'You already have a calendar link for this trip',
        statusCode: 409,
      });
    }

    return this.feeds.create(trip.id, input.userId, {
      includeItinerary: input.includeItinerary ?? true,
      includeTrip: input.includeTrip ?? true,
      locale: input.locale ?? DEFAULT_CALENDAR_LOCALE,
    });
  }
}
