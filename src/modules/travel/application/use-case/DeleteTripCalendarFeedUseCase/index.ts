import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  TripCalendarFeedAccessInput,
  TripCalendarFeedAccessSchema,
} from '@travel/application/dto/Calendar';
import { loadReadableTrip } from '@travel/application/service/TripAccess';
import { ITripCalendarFeedRepository, ITripRepository } from '@travel/domain/repository';

// Spec 153 FR 10: "Stop sharing" deletes the row; with no link it is still a success.
export class DeleteTripCalendarFeedUseCase implements UseCaseWithParams<
  TripCalendarFeedAccessInput,
  void
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripCalendarFeedRepository') private readonly feeds: ITripCalendarFeedRepository,
  ) {}

  async execute(params: TripCalendarFeedAccessInput): Promise<void> {
    const input = validate(TripCalendarFeedAccessSchema, params);
    const trip = await loadReadableTrip(this.trips, input.accessibleOwners, input.tripId);

    await this.feeds.delete(trip.id, input.userId);
  }
}
