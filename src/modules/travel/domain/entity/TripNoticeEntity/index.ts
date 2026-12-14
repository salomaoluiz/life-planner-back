import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripDestinationEntity } from '@travel/domain/entity/TripEntity';
import { TripBookingKind, TripBookingStatus, TripStatus } from '@travel/domain/enum';

// Spec 157: the light shapes the notice job reads (one batched read per tick), never the full trip.
export type BudgetNoticeLevel = 'OK' | 'OVER' | 'WARNING';
export interface NoticeBooking {
  allTravelers: boolean;
  confirmationCode: null | string;
  currency: null | string;
  endDate: null | string;
  endTime: null | string;
  fromPlace: null | string;
  id: string;
  kind: TripBookingKind;
  payAtProperty: boolean;
  startDate: string;
  startTime: null | string;
  status: TripBookingStatus;
  title: string;
  toPlace: null | string;
  totalAmount: null | number;
  travelerIds: string[];
  tripId: string;
}
export interface NoticeChecklistItem {
  daysBefore: null | number;
  doneAt: Date | null;
  id: string;
  title: string;
  travelerId: null | string;
  tripId: string;
}
// Only the MEMBER travelers (they are the only ones that receive notices).
export interface BudgetNoticeState {
  state: BudgetNoticeLevel;
  tripId: string;
  userId: string;
}
export interface NoticeData {
  bookings: NoticeBooking[];
  checklist: NoticeChecklistItem[];
  trips: NoticeTrip[];
}
export interface NoticeTraveler {
  id: string;
  muted: boolean;
  travelModeOff: boolean;
  userId: string;
}
export interface NoticeTrip {
  // Spec 158: the weather city of the eve sentence.
  destinations: Pick<TripDestinationEntity, 'geo' | 'id' | 'name'>[];
  endDate: string;
  id: string;
  name: string;
  owner: OwnerType;
  ownerId: string;
  startDate: string;
  status: TripStatus;
  travelers: NoticeTraveler[];
}
