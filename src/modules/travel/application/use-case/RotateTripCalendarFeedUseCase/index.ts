import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  TripCalendarFeedAccessInput,
  TripCalendarFeedAccessSchema,
} from '@travel/application/dto/Calendar';
import { loadReadableTrip } from '@travel/application/service/TripAccess';
import { TripCalendarFeedEntity } from '@travel/domain/entity/TripCalendarFeedEntity';
import { ITripCalendarFeedRepository, ITripRepository } from '@travel/domain/repository';

// Spec 153 FR 10: "Generate new link" bumps the version, so the old URL answers 404 at once.
export class RotateTripCalendarFeedUseCase implements UseCaseWithParams<
  TripCalendarFeedAccessInput,
  TripCalendarFeedEntity
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripCalendarFeedRepository') private readonly feeds: ITripCalendarFeedRepository,
  ) {}

  async execute(params: TripCalendarFeedAccessInput): Promise<TripCalendarFeedEntity> {
    const input = validate(TripCalendarFeedAccessSchema, params);
    const trip = await loadReadableTrip(this.trips, input.accessibleOwners, input.tripId);
    const feed = await this.feeds.findByTripAndUser(trip.id, input.userId);

    if (!feed) {
      throw new NotFoundException();
    }

    return this.feeds.rotate(feed.id);
  }
}
