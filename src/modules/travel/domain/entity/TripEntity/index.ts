import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  TripDestinationGeoStatus,
  TripEstimateMode,
  TripStatus,
  TripTravelerKind,
} from '@travel/domain/enum';
import { TripEstimate } from '@travel/domain/service/TripIdeaEstimate';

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
  createdAt: Date;
  creatorId: null | string;
  currency: null | string;
  destinations: TripDestinationEntity[];
  // Spec 164: optional while the trip is an idea; every dated consumer narrows through `isPlannedTrip`.
  durationDays: null | number;
  endDate?: string;
  estimateAmount: null | number;
  estimateMode: null | TripEstimateMode;
  icon: string;
  id: string;
  name: string;
  notes: null | string;
  owner: OwnerType;
  ownerId: string;
  startDate?: string;
  status: TripStatus;
  statusChangedAt: Date;
  travelers: TripTravelerEntity[];
  whenMonth: null | number;
  whenYear: null | number;
}

// Spec 164: a trip with exact dates (every status but IDEA).
export type PlannedTrip = { endDate: string; startDate: string } & TripEntity;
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

export function isPlannedTrip(trip: TripEntity): trip is PlannedTrip {
  return trip.status !== TripStatus.IDEA && !!trip.startDate && !!trip.endDate;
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
// Spec 164: the idea block of an idea view (detail and list cards).
export interface TripIdeaView {
  durationDays: null | number;
  placeCount: number;
  whenMonth: null | number;
  whenYear: null | number;
}
// A trip as a reader sees it: read-only for an archived family, with the status the app suggests (FR 7).
export interface TripCounts {
  cancelled: number;
  ideas: number;
  inProgress: number;
  past: number;
  upcoming: number;
}
export interface TripView extends TripEntity {
  // Spec 163 FR 1: the closing exists for this trip today (pure from status and dates).
  closingAvailable: boolean;
  // Spec 164: derived estimate (every status) and the idea block (IDEA only).
  estimate: null | TripEstimate;
  idea?: TripIdeaView;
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
