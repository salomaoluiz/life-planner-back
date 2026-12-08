// Spec 150 FR 2: settings of a day, stored only when set.
export interface TripItineraryDayEntity {
  date: string;
  destinationId: null | string;
  id: string;
  title: null | string;
  tripId: string;
}
