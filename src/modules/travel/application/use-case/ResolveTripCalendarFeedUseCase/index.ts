import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { parseCalendarToken } from '@shared/infra/calendar-token';
import { ICalendarTokenSigner } from '@shared/infra/calendar-token/types';
import { validate } from '@shared/infra/validation';
import {
  ResolveTripCalendarFeedInput,
  ResolveTripCalendarFeedSchema,
} from '@travel/application/dto/Calendar';
import { TripCalendarFeedEntity } from '@travel/domain/entity/TripCalendarFeedEntity';
import { ITripCalendarFeedRepository } from '@travel/domain/repository';

// Spec 153 FR 9, 11: token to feed. Any failure (malformed, unknown id, old version, bad signature) is the same 404;
// the caller then checks that the feed's user can still read the trip.
export class ResolveTripCalendarFeedUseCase implements UseCaseWithParams<
  ResolveTripCalendarFeedInput,
  TripCalendarFeedEntity
> {
  constructor(
    @Inject('ITripCalendarFeedRepository') private readonly feeds: ITripCalendarFeedRepository,
    @Inject('ICalendarTokenSigner') private readonly signer: ICalendarTokenSigner,
  ) {}

  async execute(params: ResolveTripCalendarFeedInput): Promise<TripCalendarFeedEntity> {
    const input = validate(ResolveTripCalendarFeedSchema, params);
    const parsed = parseCalendarToken(input.token);

    if (!parsed) {
      throw new NotFoundException();
    }

    const feed = await this.feeds.findById(parsed.feedId);

    if (!feed || !this.signer.verify(feed.id, feed.version, parsed.signature)) {
      throw new NotFoundException();
    }

    return feed;
  }
}
