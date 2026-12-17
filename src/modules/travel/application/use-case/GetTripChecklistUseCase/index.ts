import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { GetTripChecklistInput, GetTripChecklistSchema } from '@travel/application/dto/Checklist';
import {
  canWriteTrip,
  DueChecklistItem,
  withDue,
} from '@travel/application/service/ChecklistAccess';
import { loadReadableTrip, requirePlanned } from '@travel/application/service/TripAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { ITripChecklistRepository, ITripRepository } from '@travel/domain/repository';
import { ChecklistCounts, summarize } from '@travel/domain/service/ChecklistSummary';
import { compareChecklistItems } from '@travel/domain/service/TripChecklistDue';
import { suggestPreset } from '@travel/domain/service/TripChecklistPresets';

export interface TripChecklistResult {
  canWrite: boolean;
  counts: ChecklistCounts;
  items: DueChecklistItem[];
  nextDue: null | string;
  suggestedPreset: 'DOMESTIC' | 'INTERNATIONAL';
  trip: TripEntity;
}

// Spec 155 FR 5 to 7, 17 and section 7: the whole checklist of a trip in FR 7 order (`summary`: the first 5 pending).
export class GetTripChecklistUseCase implements UseCaseWithParams<
  GetTripChecklistInput,
  TripChecklistResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripChecklistRepository') private readonly checklist: ITripChecklistRepository,
  ) {}

  async execute(params: GetTripChecklistInput): Promise<TripChecklistResult> {
    const input = validate(GetTripChecklistSchema, params);
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.tripId),
    );
    const all = withDue(await this.checklist.listByTrip(trip.id), trip, input.today);
    const { counts, nextDue, preview } = summarize(all);

    return {
      canWrite: canWriteTrip(input.accessibleOwners, trip),
      counts,
      items: input.summary ? preview : [...all].sort(compareChecklistItems),
      nextDue,
      suggestedPreset: suggestPreset(
        trip.destinations.map((destination) => destination.countryCode),
      ),
      trip,
    };
  }
}
