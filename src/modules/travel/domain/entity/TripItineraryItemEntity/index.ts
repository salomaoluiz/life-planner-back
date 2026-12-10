import { TripBookingEvent, TripItineraryItemKind } from '@travel/domain/enum';

// Spec 150. `day` is an ISO date, times are `HH:mm`; `position` is dense per (trip, day).
export interface TripItineraryItemEntity {
  // Spec 151: set on BOOKING items only.
  bookingEvent: null | TripBookingEvent;
  bookingId: null | string;
  day: string;
  endTime: null | string;
  id: string;
  kind: TripItineraryItemKind;
  notes: null | string;
  placeId: null | string;
  position: number;
  startTime: null | string;
  title: null | string;
  tripId: string; // Spec 153: the source row's `updated_at`, for the calendar's `LAST-MODIFIED`.
  updatedAt?: Date;
}
// What a create or edit sets; `position` is the final index in `day` (the use case decides it).
export interface TripItineraryItemWrite {
  day: string;
  endTime: null | string;
  kind: TripItineraryItemKind;
  notes: null | string;
  placeId: null | string;
  startTime: null | string;
  title: null | string;
}
// Spec 151 FR 17: what the sync writes for a booking item (the booking holds the end time and the notes).
export interface BookingItemWrite {
  bookingEvent: TripBookingEvent;
  bookingId: string;
  day: string;
  startTime: null | string;
}
