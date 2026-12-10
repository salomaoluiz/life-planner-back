import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { BuildTripCalendarInput, BuildTripCalendarSchema } from '@travel/application/dto/Calendar';
import { loadReadableTrip } from '@travel/application/service/TripAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import {
  ITripBookingRepository,
  ITripItineraryRepository,
  ITripPlaceCategoryRepository,
  ITripPlaceRepository,
  ITripRepository,
} from '@travel/domain/repository';
import { buildTripCalendarEvents, CalendarEvent } from '@travel/domain/service/TripCalendarEvents';

export interface TripCalendarResult {
  events: CalendarEvent[];
  trip: TripEntity;
}

// Spec 153 FR 1–8: the events of a trip calendar in a few reads (trip, bookings with travelers, itinerary items and days,
// places and their categories). The itinerary is read only when the option is on.
export class BuildTripCalendarUseCase implements UseCaseWithParams<
  BuildTripCalendarInput,
  TripCalendarResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBookingRepository') private readonly bookings: ITripBookingRepository,
    @Inject('ITripItineraryRepository') private readonly itinerary: ITripItineraryRepository,
    @Inject('ITripPlaceRepository') private readonly places: ITripPlaceRepository,
    @Inject('ITripPlaceCategoryRepository')
    private readonly categories: ITripPlaceCategoryRepository,
  ) {}

  async execute(params: BuildTripCalendarInput): Promise<TripCalendarResult> {
    const input = validate(BuildTripCalendarSchema, params);
    const trip = await loadReadableTrip(this.trips, input.accessibleOwners, input.tripId);
    const withItinerary = input.includeItinerary;
    const [bookings, items, days, places] = await Promise.all([
      this.bookings.listByTrip(trip.id),
      withItinerary ? this.itinerary.listItems(trip.id) : [],
      withItinerary ? this.itinerary.listDays(trip.id) : [],
      withItinerary ? this.places.listByTrip(trip.id) : [],
    ]);
    const categoryIds = [...new Set(places.flatMap((place) => place.categoryId ?? []))];
    const categories = categoryIds.length ? await this.categories.findByIds(categoryIds) : [];

    return {
      events: buildTripCalendarEvents({
        bookings,
        categories,
        days,
        items,
        locale: input.locale,
        maxEvents: input.maxEvents,
        options: { includeItinerary: input.includeItinerary, includeTrip: input.includeTrip },
        places,
        trip,
      }),
      trip,
    };
  }
}
