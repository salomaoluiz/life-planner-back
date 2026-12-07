import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { PlaceIdInput, PlaceIdSchema } from '@travel/application/dto/Place';
import { loadPlaceOfTrip } from '@travel/application/service/PlaceAccess';
import { ITripPlaceRepository, ITripRepository } from '@travel/domain/repository';

// Spec 149 section 4: whoever can write the trip deletes its places.
export class DeleteTripPlaceUseCase implements UseCaseWithParams<PlaceIdInput, void> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripPlaceRepository') private readonly places: ITripPlaceRepository,
  ) {}

  async execute(params: PlaceIdInput): Promise<void> {
    const input = validate(PlaceIdSchema, params);
    const { place } = await loadPlaceOfTrip(
      this.places,
      this.trips,
      input.accessibleOwners,
      input.id,
      true,
    );

    await this.places.deleteById(place.id);
  }
}
