import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { UpdateTripPlaceInput, UpdateTripPlaceSchema } from '@travel/application/dto/Place';
import { loadPlaceOfTrip } from '@travel/application/service/PlaceAccess';
import { buildPlaceWrite, resolvePlaceCategory } from '@travel/application/service/PlaceWrite';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripPlaceCategoryEntity } from '@travel/domain/entity/TripPlaceCategoryEntity';
import { TripPlaceEntity } from '@travel/domain/entity/TripPlaceEntity';
import {
  ITripPlaceCategoryRepository,
  ITripPlaceRepository,
  ITripRepository,
} from '@travel/domain/repository';

// Spec 149 FR 1: any subset; `null` clears an optional field. The place keeps an archived category it already has.
export class UpdateTripPlaceUseCase implements UseCaseWithParams<
  UpdateTripPlaceInput,
  { category: null | TripPlaceCategoryEntity; place: TripPlaceEntity; trip: TripEntity }
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripPlaceRepository') private readonly places: ITripPlaceRepository,
    @Inject('ITripPlaceCategoryRepository')
    private readonly categories: ITripPlaceCategoryRepository,
  ) {}

  async execute(params: UpdateTripPlaceInput) {
    const input = validate(UpdateTripPlaceSchema, params);
    const { place, trip } = await loadPlaceOfTrip(
      this.places,
      this.trips,
      input.accessibleOwners,
      input.id,
      true,
    );
    const categoryId = await resolvePlaceCategory(this.categories, trip, {
      ...input,
      currentCategoryId: place.categoryId,
    });
    const write = buildPlaceWrite({ base: place, categoryId, fields: input, trip });

    const updated = await this.places.update(place.id, write);

    return {
      category: updated.categoryId ? await this.categories.findById(updated.categoryId) : null,
      place: updated,
      trip,
    };
  }
}
