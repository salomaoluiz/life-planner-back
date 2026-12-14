import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { PackingItemRefInput, PackingItemRefSchema } from '@travel/application/dto/Packing';
import { loadWritableTrip } from '@travel/application/service/PackingAccess';
import { ITripPackingRepository, ITripRepository } from '@travel/domain/repository';

// Spec 156 section 7: `DELETE /packing-items/:itemId`. An item of an unreadable trip is a 404.
export class DeletePackingItemUseCase implements UseCaseWithParams<PackingItemRefInput, void> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripPackingRepository') private readonly packing: ITripPackingRepository,
  ) {}

  async execute(params: PackingItemRefInput): Promise<void> {
    const input = validate(PackingItemRefSchema, params);
    const current = await this.packing.findById(input.id);

    if (!current) {
      throw new NotFoundException();
    }

    await loadWritableTrip(this.trips, input.accessibleOwners, current.tripId);
    await this.packing.deleteById(current.id);
  }
}
