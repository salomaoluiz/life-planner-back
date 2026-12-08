import { TripItineraryDayEntity } from '@travel/domain/entity/TripItineraryDayEntity';
import {
  BookingItemWrite,
  TripItineraryItemEntity,
  TripItineraryItemWrite,
} from '@travel/domain/entity/TripItineraryItemEntity';

export interface ITripItineraryRepository {
  // Spec 151: booking items do not count in the limits.
  countByDay(tripId: string, day: string): Promise<number>;
  countByTrip(tripId: string): Promise<number>;
  createBookingItem(
    tripId: string,
    item: BookingItemWrite,
    creatorId: null | string,
  ): Promise<TripItineraryItemEntity>;
  // Appended at the end of its day; the use case then fixes the order with `setOrder`.
  createItem(
    tripId: string,
    item: TripItineraryItemWrite,
    creatorId: string,
  ): Promise<TripItineraryItemEntity>;
  deleteDay(tripId: string, date: string): Promise<void>;
  deleteItem(id: string): Promise<void>;
  deleteItems(ids: string[]): Promise<void>;
  findItem(id: string): Promise<null | TripItineraryItemEntity>;
  listDays(tripId: string): Promise<TripItineraryDayEntity[]>;
  // Ordered by day then position.
  listItems(tripId: string): Promise<TripItineraryItemEntity[]>;
  // Spec 151: a booking item moves to another day or time (at the end of the day; the sync fixes the order).
  moveBookingItem(
    id: string,
    day: string,
    startTime: null | string,
  ): Promise<TripItineraryItemEntity>;
  // Sets the fields of an item; a changed `day` puts it at the end of the new day.
  saveItem(id: string, item: TripItineraryItemWrite): Promise<TripItineraryItemEntity>;
  // Positions 0..n-1 in ONE statement.
  setOrder(itemIds: string[]): Promise<void>;
  upsertDay(
    tripId: string,
    date: string,
    settings: { destinationId: null | string; title: null | string },
  ): Promise<TripItineraryDayEntity>;
  // Runs `work` in one transaction holding the row lock of the trip (spec 150 section 6).
  withTripLock<T>(tripId: string, work: () => Promise<T>): Promise<T>;
}
