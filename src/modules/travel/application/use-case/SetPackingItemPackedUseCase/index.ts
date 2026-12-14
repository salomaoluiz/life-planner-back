import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { PackingItemRefInput, PackingItemRefSchema } from '@travel/application/dto/Packing';
import { loadWritableTrip } from '@travel/application/service/PackingAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripPackingItemEntity } from '@travel/domain/entity/TripPackingItemEntity';
import { ITripPackingRepository, ITripRepository } from '@travel/domain/repository';

// Spec 156 FR 12: ticks the item (idempotent: a packed item keeps the first packed_by/packed_at). Records no activity.
export class SetPackingItemPackedUseCase implements UseCaseWithParams<
  PackingItemRefInput,
  { item: TripPackingItemEntity; trip: TripEntity }
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripPackingRepository') private readonly packing: ITripPackingRepository,
  ) {}

  async execute(
    params: PackingItemRefInput,
  ): Promise<{ item: TripPackingItemEntity; trip: TripEntity }> {
    const input = validate(PackingItemRefSchema, params);
    const current = await this.packing.findById(input.id);

    if (!current) {
      throw new NotFoundException();
    }

    const trip = await loadWritableTrip(this.trips, input.accessibleOwners, current.tripId);

    return { item: await this.packing.setPacked(current.id, input.userId), trip };
  }
}
