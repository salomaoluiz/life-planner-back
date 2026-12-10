import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  RecordTripCalendarFetchInput,
  RecordTripCalendarFetchSchema,
} from '@travel/application/dto/Calendar';
import { ITripCalendarFeedRepository } from '@travel/domain/repository';

export const FETCH_WRITE_INTERVAL_MS = 10 * 60_000;

// Spec 153 FR 12: `last_fetched_at` is written at most once every 10 minutes.
export class RecordTripCalendarFetchUseCase implements UseCaseWithParams<
  RecordTripCalendarFetchInput,
  void
> {
  constructor(
    @Inject('ITripCalendarFeedRepository') private readonly feeds: ITripCalendarFeedRepository,
  ) {}

  async execute(params: RecordTripCalendarFetchInput): Promise<void> {
    const input = validate(RecordTripCalendarFetchSchema, params);

    await this.feeds.touchFetched(
      input.feedId,
      input.now,
      new Date(input.now.getTime() - FETCH_WRITE_INTERVAL_MS),
    );
  }
}
