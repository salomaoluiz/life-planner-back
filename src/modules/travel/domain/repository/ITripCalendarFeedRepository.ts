import {
  TripCalendarFeedEntity,
  TripCalendarFeedWrite,
} from '@travel/domain/entity/TripCalendarFeedEntity';

export interface ITripCalendarFeedRepository {
  create(
    tripId: string,
    userId: string,
    feed: TripCalendarFeedWrite,
  ): Promise<TripCalendarFeedEntity>;
  // Idempotent: nothing to delete is not an error.
  delete(tripId: string, userId: string): Promise<void>;
  findById(id: string): Promise<null | TripCalendarFeedEntity>;
  findByTripAndUser(tripId: string, userId: string): Promise<null | TripCalendarFeedEntity>;
  // version + 1 and `rotatedAt` now; the old token stops working at once.
  rotate(id: string): Promise<TripCalendarFeedEntity>;
  // Writes `lastFetchedAt` only when the stored one is older than `olderThan` (FR 12: at most every 10 minutes).
  touchFetched(id: string, now: Date, olderThan: Date): Promise<void>;
  update(id: string, feed: Partial<TripCalendarFeedWrite>): Promise<TripCalendarFeedEntity>;
}
