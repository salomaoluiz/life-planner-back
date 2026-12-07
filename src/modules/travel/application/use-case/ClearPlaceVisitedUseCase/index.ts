import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { PlaceIdInput, PlaceIdSchema } from '@travel/application/dto/Place';
import { loadPlaceOfTrip } from '@travel/application/service/PlaceAccess';
import { TripPlaceEntity } from '@travel/domain/entity/TripPlaceEntity';
import { ITripPlaceRepository, ITripRepository } from '@travel/domain/repository';

// Spec 149 FR 13: "Undo" clears the date, the rating and the recommendation.
export class ClearPlaceVisitedUseCase implements UseCaseWithParams<PlaceIdInput, TripPlaceEntity> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripPlaceRepository') private readonly places: ITripPlaceRepository,
  ) {}

  async execute(params: PlaceIdInput): Promise<TripPlaceEntity> {
    const input = validate(PlaceIdSchema, params);
    const { place } = await loadPlaceOfTrip(
      this.places,
      this.trips,
      input.accessibleOwners,
      input.id,
      true,
    );

    return this.places.clearVisit(place.id);
  }
}
