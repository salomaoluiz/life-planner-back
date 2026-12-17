import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { GetItineraryInput, GetItinerarySchema } from '@travel/application/dto/Itinerary';
import {
  isArchived,
  loadReadableTrip,
  requirePlanned,
} from '@travel/application/service/TripAccess';
import { TripBookingEntity } from '@travel/domain/entity/TripBookingEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripItineraryItemEntity } from '@travel/domain/entity/TripItineraryItemEntity';
import { TripPlaceCategoryEntity } from '@travel/domain/entity/TripPlaceCategoryEntity';
import { TripPlaceEntity } from '@travel/domain/entity/TripPlaceEntity';
import { TripStatus } from '@travel/domain/enum';
import {
  ITripBookingRepository,
  ITripItineraryRepository,
  ITripPlaceCategoryRepository,
  ITripPlaceRepository,
  ITripRepository,
} from '@travel/domain/repository';
import { BookingEventItem, nextBookingEvent } from '@travel/domain/service/BookingEvents';
import {
  datesOf,
  dayNumber,
  itemsByDate,
  outsideGroups,
  plannedCount,
  shiftDate,
} from '@travel/domain/service/ItineraryDays';
import { toSchedulePlaceIds } from '@travel/domain/service/ItinerarySchedule';

export interface ItineraryDay {
  date: string;
  destinationId: null | string;
  items: TripItineraryItemEntity[];
  number: number;
  title: null | string;
}
export interface ItineraryResult {
  // Spec 151: every booking of the trip (booking items point at them); one extra read.
  bookings: TripBookingEntity[];
  canWrite: boolean;
  categories: TripPlaceCategoryEntity[];
  counts: { days: number; items: number; outside: number; planned: number; toSchedule: number };
  days: ItineraryDay[];
  // Summary only: the count of items per date (inside and outside the dates).
  dayCounts: Record<string, number>;
  // Spec 151 FR 19: summary only, the first booking event after today.
  nextBooking: ({ bookingId: string } & BookingEventItem) | null;
  outside: { date: string; items: TripItineraryItemEntity[] }[];
  places: TripPlaceEntity[];
  // Summary only: the days of FR 20.
  preview: ItineraryDay[];
  summary: boolean;
  tomorrowFirst: { name: string; startTime: null | string } | null;
  toSchedule: string[];
  trip: TripEntity;
}

// Spec 150 FR 1, 13, 18, 20, 21, 23: the whole itinerary in 5 reads (trip, day settings, items, places, categories).
// `summary`: only the preview days of FR 20 and the lookups they use.
export class GetTripItineraryUseCase implements UseCaseWithParams<
  GetItineraryInput,
  ItineraryResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripItineraryRepository') private readonly itinerary: ITripItineraryRepository,
    @Inject('ITripPlaceRepository') private readonly places: ITripPlaceRepository,
    @Inject('ITripBookingRepository') private readonly bookingsRepo: ITripBookingRepository,
    @Inject('ITripPlaceCategoryRepository')
    private readonly categories: ITripPlaceCategoryRepository,
  ) {}

  private async categoriesOf(places: TripPlaceEntity[]): Promise<TripPlaceCategoryEntity[]> {
    const ids = [...new Set(places.flatMap((place) => place.categoryId ?? []))];

    return ids.length ? this.categories.findByIds(ids) : [];
  }

  async execute(params: GetItineraryInput): Promise<ItineraryResult> {
    const input = validate(GetItinerarySchema, params);
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.id),
    );
    const [settings, items, places, bookings] = await Promise.all([
      this.itinerary.listDays(trip.id),
      this.itinerary.listItems(trip.id),
      this.places.listByTrip(trip.id),
      this.bookingsRepo.listByTrip(trip.id),
    ]);
    const dates = datesOf(trip.startDate, trip.endDate);
    const byDate = itemsByDate(items);
    const settingsByDate = new Map(settings.map((row) => [row.date, row]));
    const days: ItineraryDay[] = dates.map((date) => ({
      date,
      destinationId: settingsByDate.get(date)?.destinationId ?? null,
      items: byDate.get(date) ?? [],
      number: dayNumber(trip.startDate, date),
      title: settingsByDate.get(date)?.title ?? null,
    }));
    const outside = outsideGroups(items, trip.startDate, trip.endDate);
    const toSchedule = toSchedulePlaceIds(places, items, trip.startDate, trip.endDate);
    const counts = {
      days: dates.length,
      items: items.length - outside.reduce((sum, group) => sum + group.items.length, 0),
      outside: outside.reduce((sum, group) => sum + group.items.length, 0),
      planned: plannedCount(dates, items),
      toSchedule: toSchedule.length,
    };
    const base = {
      bookings,
      canWrite: !isArchived(input.accessibleOwners, trip),
      counts,
      days,
      outside,
      toSchedule,
      trip,
    };

    if (!input.summary) {
      return {
        ...base,
        categories: await this.categoriesOf(places),
        dayCounts: {},
        nextBooking: null,
        places,
        preview: [],
        summary: false,
        tomorrowFirst: null,
      };
    }

    const preview = this.previewOf(trip, days, input.today);
    const tomorrow = days.find((day) => day.date === shiftDate(input.today, 1));
    const first = tomorrow?.items[0];
    const placeById = new Map(places.map((place) => [place.id, place]));
    const used = new Set(
      [...preview.flatMap((day) => day.items), ...(first ? [first] : [])].flatMap(
        (item) => item.placeId ?? [],
      ),
    );
    const usedPlaces = places.filter((place) => used.has(place.id));

    return {
      ...base,
      categories: await this.categoriesOf(usedPlaces),
      dayCounts: Object.fromEntries(
        [...itemsByDate(items)].map(([date, list]) => [date, list.length]),
      ),
      days: [],
      nextBooking: nextBookingEvent(bookings, input.today),
      places: usedPlaces,
      preview,
      summary: true,
      tomorrowFirst: first
        ? {
            name: this.itemName(first, placeById, bookings),
            startTime: first.startTime,
          }
        : null,
    };
  }

  private itemName(
    item: TripItineraryItemEntity,
    placeById: Map<string, TripPlaceEntity>,
    bookings: TripBookingEntity[],
  ): string {
    if (item.bookingId) {
      return bookings.find((booking) => booking.id === item.bookingId)?.title ?? '';
    }

    return (item.placeId ? placeById.get(item.placeId)?.name : item.title) ?? '';
  }

  // FR 20: PLANNING/CANCELLED the first two days; IN_PROGRESS today and the next day when today is inside the dates
  // (else the first two); DONE none.
  private previewOf(trip: TripEntity, days: ItineraryDay[], today: string): ItineraryDay[] {
    if (trip.status === TripStatus.DONE) {
      return [];
    }
    if (trip.status === TripStatus.IN_PROGRESS) {
      const at = days.findIndex((day) => day.date === today);

      if (at >= 0) {
        return days.slice(at, at + 2);
      }
    }

    return days.slice(0, 2);
  }
}
