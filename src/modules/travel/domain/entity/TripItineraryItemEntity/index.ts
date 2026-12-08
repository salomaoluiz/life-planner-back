import { TripItineraryItemKind } from '@travel/domain/enum';

// Spec 150. `day` is an ISO date, times are `HH:mm`; `position` is dense per (trip, day).
export interface TripItineraryItemEntity {
  day: string;
  endTime: null | string;
  id: string;
  kind: TripItineraryItemKind;
  notes: null | string;
  placeId: null | string;
  position: number;
  startTime: null | string;
  title: null | string;
  tripId: string;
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
