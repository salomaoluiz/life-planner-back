import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { UpdatePackingItemInput, UpdatePackingItemSchema } from '@travel/application/dto/Packing';
import {
  assertQuantity,
  assertTraveler,
  loadWritableTrip,
} from '@travel/application/service/PackingAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripPackingItemEntity } from '@travel/domain/entity/TripPackingItemEntity';
import { PackingQuantityMode } from '@travel/domain/enum';
import { ITripPackingRepository, ITripRepository } from '@travel/domain/repository';
import { checklistTitleKey } from '@travel/domain/service/ChecklistTitleKey';
import { cleanText } from '@travel/domain/service/PackingApply';

function mergeQuantity(
  current: TripPackingItemEntity,
  input: {
    quantity?: null | number;
    quantityMax?: null | number;
    quantityMode?: PackingQuantityMode;
  },
) {
  const mode = input.quantityMode ?? current.quantityMode;

  if (mode === PackingQuantityMode.NONE) {
    return { mode, quantity: null, quantityMax: null };
  }

  const quantity = input.quantity === undefined ? current.quantity : input.quantity;
  const kept = input.quantityMax === undefined ? current.quantityMax : input.quantityMax;

  return { mode, quantity, quantityMax: mode === PackingQuantityMode.FIXED ? null : kept };
}

// Spec 156 section 7: any subset of the create fields except `perTraveler`; `null` clears an optional. The quantity
// is checked on the item as it will be after the change. Switching to NONE clears the numbers.
export class UpdatePackingItemUseCase implements UseCaseWithParams<
  UpdatePackingItemInput,
  { item: TripPackingItemEntity; trip: TripEntity }
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripPackingRepository') private readonly packing: ITripPackingRepository,
  ) {}

  async execute(
    params: UpdatePackingItemInput,
  ): Promise<{ item: TripPackingItemEntity; trip: TripEntity }> {
    const input = validate(UpdatePackingItemSchema, params);
    const current = await this.packing.findById(input.id);

    if (!current) {
      throw new NotFoundException();
    }

    const trip = await loadWritableTrip(this.trips, input.accessibleOwners, current.tripId);

    assertTraveler(trip, input.travelerId);

    const { mode, quantity, quantityMax } = mergeQuantity(current, input);

    assertQuantity({ quantity, quantityMax, quantityMode: mode });

    const quantityChanged =
      input.quantityMode !== undefined ||
      input.quantity !== undefined ||
      input.quantityMax !== undefined;
    const item = await this.packing.update(current.id, {
      ...(input.category === undefined
        ? {}
        : { category: cleanText(input.category), categoryKey: checklistTitleKey(input.category) }),
      ...(input.name === undefined
        ? {}
        : { name: cleanText(input.name), nameKey: checklistTitleKey(input.name) }),
      ...(input.notes === undefined ? {} : { notes: input.notes }),
      ...(quantityChanged ? { quantity, quantityMax, quantityMode: mode } : {}),
      ...(input.toBuy === undefined ? {} : { toBuy: input.toBuy }),
      ...(input.travelerId === undefined ? {} : { travelerId: input.travelerId }),
    });

    return { item, trip };
  }
}
