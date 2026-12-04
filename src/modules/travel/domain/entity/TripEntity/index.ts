import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripStatus, TripTravelerKind } from '@travel/domain/enum';

// Dates are ISO days (`YYYY-MM-DD`): a trip has no time of day.
export interface TripDestinationEntity {
  countryCode: string;
  name: string;
}
export interface TripEntity {
  color: string;
  creatorId: null | string;
  currency: null | string;
  destinations: TripDestinationEntity[];
  endDate: string;
  icon: string;
  id: string;
  name: string;
  owner: OwnerType;
  ownerId: string;
  startDate: string;
  status: TripStatus;
  statusChangedAt: Date;
  travelers: TripTravelerEntity[];
}
export interface TripTravelerEntity {
  formerMember: boolean;
  id: string;
  kind: TripTravelerKind;
  // A MEMBER's name is read from the user at query time; a GUEST's name is stored.
  name: string;
  userId: null | string;
}

// Spec 144: what a finance row's chip and the filters need of a trip.
export interface TripLookup {
  color: string;
  icon: string;
  id: string;
  name: string;
  owner: OwnerType;
  ownerId: string;
}
// A trip as a reader sees it: read-only for an archived family, with the status the app suggests (FR 7).
export interface TripCounts {
  cancelled: number;
  inProgress: number;
  past: number;
  upcoming: number;
}
export interface TripView extends TripEntity {
  readOnly: boolean;
  suggestedStatus?: TripStatus;
}
