import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { ListTripPlacesInput, ListTripPlacesSchema } from '@travel/application/dto/Place';
import { isArchived, loadReadableTrip } from '@travel/application/service/TripAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripPlaceCategoryEntity } from '@travel/domain/entity/TripPlaceCategoryEntity';
import { TripPlaceEntity } from '@travel/domain/entity/TripPlaceEntity';
import { PLACE_SUMMARY_LIMIT } from '@travel/domain/enum';
import {
  ITripItineraryRepository,
  ITripPlaceCategoryRepository,
  ITripPlaceRepository,
  ITripRepository,
} from '@travel/domain/repository';
import { scheduledOn } from '@travel/domain/service/ItinerarySchedule';
import { estimatePlaces, PlaceEstimateResult } from '@travel/domain/service/PlaceEstimate';
import { countPlaces, orderPlaces } from '@travel/domain/service/PlaceOrder';

export interface TripPlacesResult {
  canWrite: boolean;
  categories: TripPlaceCategoryEntity[];
  counts: { must: number; total: number; visited: number };
  estimate: null | PlaceEstimateResult;
  items: TripPlaceEntity[];
  // Spec 150 FR 15: dates inside the trip where each place has an item (not read for the summary).
  scheduledOn: Record<string, string[]>;
  trip: TripEntity;
}

// Spec 149 FR 14, 17, 18: one read of the trip's places in the display order (`summary`: the first five and the
// counts, no estimate), the category lookup and the estimate with the rates of today.
export class ListTripPlacesUseCase implements UseCaseWithParams<
  ListTripPlacesInput,
  TripPlacesResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripPlaceRepository') private readonly places: ITripPlaceRepository,
    @Inject('ITripPlaceCategoryRepository')
    private readonly categories: ITripPlaceCategoryRepository,
    @Inject('ITripItineraryRepository') private readonly itinerary: ITripItineraryRepository,
  ) {}

  private async estimate(
    places: TripPlaceEntity[],
    input: {
      minorFactor?: (currency: string) => number;
      resolveRates?: (c: string[]) => Promise<{ currency: string; rate: string }[]>;
    },
  ): Promise<null | PlaceEstimateResult> {
    const foreign = [
      ...new Set(
        places.flatMap((place) =>
          place.cost && place.cost.currency !== 'BRL' ? [place.cost.currency] : [],
        ),
      ),
    ];
    const rates = foreign.length && input.resolveRates ? await input.resolveRates(foreign) : [];

    return estimatePlaces(places, rates, input.minorFactor ?? (() => 100));
  }

  async execute(params: ListTripPlacesInput): Promise<TripPlacesResult> {
    const input = validate(ListTripPlacesSchema, params);
    const trip = await loadReadableTrip(this.trips, input.accessibleOwners, input.id);
    const ordered = orderPlaces(await this.places.listByTrip(trip.id));
    const items = input.summary ? ordered.slice(0, PLACE_SUMMARY_LIMIT) : ordered;
    const categoryIds = [...new Set(items.flatMap((place) => place.categoryId ?? []))];

    const schedule = input.summary ? [] : await this.itinerary.listItems(trip.id);

    return {
      canWrite: !isArchived(input.accessibleOwners, trip),
      categories: categoryIds.length ? await this.categories.findByIds(categoryIds) : [],
      counts: countPlaces(ordered),
      estimate: input.summary ? null : await this.estimate(ordered, input),
      items,
      scheduledOn: Object.fromEntries(
        items.map((place) => [
          place.id,
          scheduledOn(place.id, schedule, trip.startDate, trip.endDate),
        ]),
      ),
      trip,
    };
  }
}
