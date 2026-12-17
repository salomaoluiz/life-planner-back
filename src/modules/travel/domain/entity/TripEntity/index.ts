import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripDestinationGeoStatus, TripStatus, TripTravelerKind } from '@travel/domain/enum';

// Dates are ISO days (`YYYY-MM-DD`): a trip has no time of day.
export interface TripDestinationEntity {
  countryCode: string;
  // Spec 158: where the weather is read (stored, never part of the 143 activity snapshot).
  geo: null | TripDestinationGeo;
  geoStatus: TripDestinationGeoStatus;
  // Spec 149: stable id, so a trip edit keeps the places that point at the destination.
  id: string;
  name: string;
}
export interface TripDestinationGeo {
  elevation: null | number;
  label: string;
  latitude: number;
  longitude: number;
  sourceId: number;
  timezone: string;
}
export interface TripEntity {
  // Spec 163 FR 20: when the trip was DONE with nothing pending; null otherwise.
  closedAt: Date | null;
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
  // Spec 145: the traveler turned the travel mode off for this trip.
  travelModeOff: boolean;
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
// Spec 145 FR 4: what the clients need of an active trip to default the finance forms.
export interface TravelModeTrip {
  color: string;
  currency: null | string;
  endDate: string;
  icon: string;
  id: string;
  name: string;
  startDate: string;
}
// Spec 145 section 7: the requester's mode on a trip.
export interface TravelModeState {
  available: boolean;
  enabled: boolean;
}
// A trip as a reader sees it: read-only for an archived family, with the status the app suggests (FR 7).
export interface TripCounts {
  cancelled: number;
  inProgress: number;
  past: number;
  upcoming: number;
}
export interface TripView extends TripEntity {
  // Spec 163 FR 1: the closing exists for this trip today (pure from status and dates).
  closingAvailable: boolean;
  readOnly: boolean;
  suggestedStatus?: TripStatus;
}

// Spec 154: the light row the Home card ranks (the full trip is read only for the shown cards).
export interface HomeCandidate {
  createdAt: Date;
  dismissed: boolean;
  endDate: string;
  id: string;
  owner: OwnerType;
  ownerId: string;
  startDate: string;
  status: TripStatus;
}
