import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { CreateTripPlaceInput, CreateTripPlaceSchema } from '@travel/application/dto/Place';
import { buildPlaceWrite, resolvePlaceCategory } from '@travel/application/service/PlaceWrite';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripPlaceCategoryEntity } from '@travel/domain/entity/TripPlaceCategoryEntity';
import { TripPlaceEntity } from '@travel/domain/entity/TripPlaceEntity';
import { MAX_PLACES_PER_TRIP } from '@travel/domain/enum';
import {
  ITripPlaceCategoryRepository,
  ITripPlaceRepository,
  ITripRepository,
} from '@travel/domain/repository';

export interface CreatedPlace {
  category: null | TripPlaceCategoryEntity;
  place: TripPlaceEntity;
  trip: TripEntity;
}

// Spec 149 FR 1 to 6, 11: any trip status, 300 places per trip, a suggested category is created for the trip owner.
export class CreateTripPlaceUseCase implements UseCaseWithParams<
  CreateTripPlaceInput,
  CreatedPlace
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripPlaceRepository') private readonly places: ITripPlaceRepository,
    @Inject('ITripPlaceCategoryRepository')
    private readonly categories: ITripPlaceCategoryRepository,
  ) {}

  async execute(params: CreateTripPlaceInput): Promise<CreatedPlace> {
    const input = validate(CreateTripPlaceSchema, params);
    const trip = await loadReadableTrip(this.trips, input.accessibleOwners, input.tripId);

    ensureOwnerWritable(input.accessibleOwners, trip);

    if ((await this.places.countByTrip(trip.id)) >= MAX_PLACES_PER_TRIP) {
      throw tripRefusal('TRIP_PLACES_LIMIT', 'A trip holds up to 300 places');
    }

    const categoryId = await resolvePlaceCategory(this.categories, trip, input);
    const write = buildPlaceWrite({ categoryId, fields: input, trip });

    const place = await this.places.create(trip.id, write, input.userId);

    return {
      category: place.categoryId ? await this.categories.findById(place.categoryId) : null,
      place,
      trip,
    };
  }
}
