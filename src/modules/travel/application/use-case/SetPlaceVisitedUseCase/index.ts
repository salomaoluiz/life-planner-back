import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { SetPlaceVisitedInput, SetPlaceVisitedSchema } from '@travel/application/dto/Place';
import { loadPlaceOfTrip } from '@travel/application/service/PlaceAccess';
import { TripPlaceEntity } from '@travel/domain/entity/TripPlaceEntity';
import { ITripPlaceRepository, ITripRepository } from '@travel/domain/repository';

// Spec 149 FR 13: any date is accepted (people log late); rating and recommend are optional.
export class SetPlaceVisitedUseCase implements UseCaseWithParams<
  SetPlaceVisitedInput,
  TripPlaceEntity
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripPlaceRepository') private readonly places: ITripPlaceRepository,
  ) {}

  async execute(params: SetPlaceVisitedInput): Promise<TripPlaceEntity> {
    const input = validate(SetPlaceVisitedSchema, params);
    const { place } = await loadPlaceOfTrip(
      this.places,
      this.trips,
      input.accessibleOwners,
      input.id,
      true,
    );

    return this.places.setVisit(place.id, {
      rating: input.rating ?? null,
      recommend: input.recommend ?? null,
      visitedOn: input.visitedOn,
    });
  }
}
