import { TripBookingKind, TripBookingStatus } from '@travel/domain/enum';

// Spec 151. Dates are ISO days, times `HH:mm` in the local time of the place; money is minor units.
export interface TripBookingEntity {
  address: null | string;
  allTravelers: boolean;
  confirmationCode: null | string;
  createdAt: Date;
  currency: null | string;
  destinationId: null | string;
  endDate: null | string;
  endTime: null | string;
  flightNumber: null | string;
  fromPlace: null | string;
  id: string;
  kind: TripBookingKind;
  notes: null | string;
  payAtProperty: boolean;
  phone: null | string;
  startDate: string;
  startTime: null | string;
  status: TripBookingStatus;
  supplier: null | string;
  title: string;
  toPlace: null | string;
  totalAmount: null | number;
  travelerIds: string[];
  tripId: string;
  updatedAt?: Date;
  url: null | string; // Spec 153: the source row's `updated_at`, for the calendar's `LAST-MODIFIED`.
}
// What a create or edit sets (everything but the identity).
export type TripBookingWrite = Omit<TripBookingEntity, 'createdAt' | 'id' | 'tripId'>;
