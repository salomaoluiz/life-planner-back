import { CalendarLocale } from '@travel/domain/service/TripCalendarLabels';

// Spec 153: the private calendar link of one user on one trip. The token is derived from `id` and `version`.
export interface TripCalendarFeedEntity {
  createdAt: Date;
  id: string;
  includeItinerary: boolean;
  includeTrip: boolean;
  lastFetchedAt: Date | null;
  locale: CalendarLocale;
  rotatedAt: Date | null;
  tripId: string;
  userId: string;
  version: number;
}
// What a create or an edit sets.
export interface TripCalendarFeedWrite {
  includeItinerary: boolean;
  includeTrip: boolean;
  locale: CalendarLocale;
}
