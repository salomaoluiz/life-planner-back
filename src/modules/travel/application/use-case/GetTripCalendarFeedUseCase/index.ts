import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  TripCalendarFeedAccessInput,
  TripCalendarFeedAccessSchema,
} from '@travel/application/dto/Calendar';
import { loadReadableTrip } from '@travel/application/service/TripAccess';
import { TripCalendarFeedEntity } from '@travel/domain/entity/TripCalendarFeedEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { ITripCalendarFeedRepository, ITripRepository } from '@travel/domain/repository';

export interface TripCalendarFeedResult {
  feed: null | TripCalendarFeedEntity;
  trip: TripEntity;
}

// Spec 153 section 4: the caller's own link on a trip they can read (404 otherwise); nobody sees another user's link.
export class GetTripCalendarFeedUseCase implements UseCaseWithParams<
  TripCalendarFeedAccessInput,
  TripCalendarFeedResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripCalendarFeedRepository') private readonly feeds: ITripCalendarFeedRepository,
  ) {}

  async execute(params: TripCalendarFeedAccessInput): Promise<TripCalendarFeedResult> {
    const input = validate(TripCalendarFeedAccessSchema, params);
    const trip = await loadReadableTrip(this.trips, input.accessibleOwners, input.tripId);

    return { feed: await this.feeds.findByTripAndUser(trip.id, input.userId), trip };
  }
}
