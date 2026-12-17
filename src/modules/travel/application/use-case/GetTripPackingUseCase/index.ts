import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { GetTripPackingInput, GetTripPackingSchema } from '@travel/application/dto/Packing';
import { canWriteTrip } from '@travel/application/service/PackingAccess';
import { loadReadableTrip, requirePlanned } from '@travel/application/service/TripAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripPackingItemEntity } from '@travel/domain/entity/TripPackingItemEntity';
import { ITripPackingRepository, ITripRepository } from '@travel/domain/repository';
import { tripDays } from '@travel/domain/service/PackingQuantity';
import {
  comparePackingItems,
  PackingSummary,
  rowsFromItems,
  summarizeRows,
} from '@travel/domain/service/PackingSummary';

export interface TripPackingResult extends PackingSummary {
  canWrite: boolean;
  items: TripPackingItemEntity[];
  trip: TripEntity;
  tripDays: number;
}

// Spec 156 section 7: the whole list in FR 7 order (`summary`: only the grouped counts, no items).
export class GetTripPackingUseCase implements UseCaseWithParams<
  GetTripPackingInput,
  TripPackingResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripPackingRepository') private readonly packing: ITripPackingRepository,
  ) {}

  async execute(params: GetTripPackingInput): Promise<TripPackingResult> {
    const input = validate(GetTripPackingSchema, params);
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.tripId),
    );
    const base = {
      canWrite: canWriteTrip(input.accessibleOwners, trip),
      trip,
      tripDays: tripDays(trip.startDate, trip.endDate),
    };

    if (input.summary) {
      return {
        ...base,
        ...summarizeRows(await this.packing.countCategories(trip.id)),
        items: [],
      };
    }

    const items = (await this.packing.listByTrip(trip.id)).sort(comparePackingItems);

    return { ...base, ...summarizeRows(rowsFromItems(items)), items };
  }
}
