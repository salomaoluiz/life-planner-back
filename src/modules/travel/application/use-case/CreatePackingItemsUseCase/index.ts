import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { CreatePackingItemsInput, CreatePackingItemsSchema } from '@travel/application/dto/Packing';
import {
  assertQuantity,
  assertTraveler,
  loadWritableTrip,
  packingLimitRefusal,
} from '@travel/application/service/PackingAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripPackingItemEntity } from '@travel/domain/entity/TripPackingItemEntity';
import { MAX_PACKING_ITEMS } from '@travel/domain/enum';
import { ITripPackingRepository, ITripRepository } from '@travel/domain/repository';
import { expandPackingItem } from '@travel/domain/service/PackingApply';

// Spec 156 FR 1 to 4: one item, or one per traveler of the trip at that moment; 300 per trip, checked for the whole
// batch under the trip lock so nothing is written when it does not fit. Duplicates by hand are allowed.
export class CreatePackingItemsUseCase implements UseCaseWithParams<
  CreatePackingItemsInput,
  { items: TripPackingItemEntity[]; trip: TripEntity }
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripPackingRepository') private readonly packing: ITripPackingRepository,
  ) {}

  async execute(
    params: CreatePackingItemsInput,
  ): Promise<{ items: TripPackingItemEntity[]; trip: TripEntity }> {
    const input = validate(CreatePackingItemsSchema, params);
    const trip = await loadWritableTrip(this.trips, input.accessibleOwners, input.tripId);
    const quantity = {
      quantity: input.quantity ?? null,
      quantityMax: input.quantityMax ?? null,
      quantityMode: input.quantityMode,
    };

    assertQuantity(quantity);
    assertTraveler(trip, input.travelerId);

    const batch = expandPackingItem(
      {
        category: input.category,
        name: input.name,
        notes: input.notes ?? null,
        perTraveler: input.perTraveler ?? false,
        toBuy: input.toBuy ?? false,
        ...quantity,
      },
      trip.travelers,
      input.travelerId ?? null,
    );

    const items = await this.packing.withTripLock(trip.id, async () => {
      const count = (await this.packing.countByTrip(trip.id)) + batch.length;

      if (count > MAX_PACKING_ITEMS) {
        throw packingLimitRefusal({ count, limit: MAX_PACKING_ITEMS });
      }

      return this.packing.createMany(trip.id, batch, input.userId);
    });

    return { items, trip };
  }
}
