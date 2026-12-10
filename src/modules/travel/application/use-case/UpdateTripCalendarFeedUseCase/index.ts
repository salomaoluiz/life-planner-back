import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  UpdateTripCalendarFeedInput,
  UpdateTripCalendarFeedSchema,
} from '@travel/application/dto/Calendar';
import { loadReadableTrip } from '@travel/application/service/TripAccess';
import { TripCalendarFeedEntity } from '@travel/domain/entity/TripCalendarFeedEntity';
import { ITripCalendarFeedRepository, ITripRepository } from '@travel/domain/repository';

// Spec 153 FR 10: changing the options or the language keeps the URL (the version does not change).
export class UpdateTripCalendarFeedUseCase implements UseCaseWithParams<
  UpdateTripCalendarFeedInput,
  TripCalendarFeedEntity
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripCalendarFeedRepository') private readonly feeds: ITripCalendarFeedRepository,
  ) {}

  async execute(params: UpdateTripCalendarFeedInput): Promise<TripCalendarFeedEntity> {
    const input = validate(UpdateTripCalendarFeedSchema, params);
    const trip = await loadReadableTrip(this.trips, input.accessibleOwners, input.tripId);
    const feed = await this.feeds.findByTripAndUser(trip.id, input.userId);

    if (!feed) {
      throw new NotFoundException();
    }

    return this.feeds.update(feed.id, {
      ...(input.includeItinerary === undefined ? {} : { includeItinerary: input.includeItinerary }),
      ...(input.includeTrip === undefined ? {} : { includeTrip: input.includeTrip }),
      ...(input.locale === undefined ? {} : { locale: input.locale }),
    });
  }
}
