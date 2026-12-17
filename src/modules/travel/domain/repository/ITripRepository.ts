import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import {
  HomeCandidate,
  TripCounts,
  TripEntity,
  TripLookup,
} from '@travel/domain/entity/TripEntity';
import {
  TripEstimateMode,
  TripGroup,
  TripIdeaBlockerKind,
  TripStatus,
  TripTravelerKind,
} from '@travel/domain/enum';

export interface NewTripTraveler {
  // Set when the row already exists on the trip (a later spec hangs data on the traveler id).
  id?: string;
  kind: TripTravelerKind;
  name?: string;
  userId?: string;
}
// Spec 148 FR 16: the trips a comparison can pick (never IDEA), newest start first; same cursor as the past list.
export interface TripCandidatesParams {
  cursor?: string;
  limit: number;
  owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[];
}
export interface TripListParams {
  cursor?: string;
  group: TripGroup;
  includeCancelled: boolean;
  limit: number;
  owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[];
}
export interface TripWrite {
  color: string;
  currency: null | string;
  destinations: { countryCode: string; id?: string; name: string }[];
  // Spec 164: when, duration, estimate and note are trip fields; dates are null on an idea.
  durationDays: null | number;
  endDate: null | string;
  estimateAmount: null | number;
  estimateMode: null | TripEstimateMode;
  icon: string;
  name: string;
  notes: null | string;
  owner: OwnerType;
  ownerId: string;
  // Spec 150 FR 22: items and day settings of the trip move by this many days, in the same transaction.
  shiftItineraryDays?: number;
  startDate: null | string;
  status: TripStatus;
  travelers: NewTripTraveler[];
  whenMonth: null | number;
  whenYear: null | number;
}

// Spec 164 FR 18: travel rows that block a trip from going back to an idea (finance rows come from CountTripRowsUseCase).
export type TripIdeaBlockerCounts = Partial<Record<TripIdeaBlockerKind, number>>;

// `hasMore`: the page was cut at the limit and another one follows it.
export interface ITripRepository {
  // Rows of `userId` in the trips of the family become GUEST rows with the user's current name (FR 18).
  convertMembersToGuests(userId: string, familyId: string): Promise<number>;
  count(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Promise<TripCounts>;
  // Spec 164 FR 18: grouped travel counts of what blocks going back to an idea (no finance rows).
  countIdeaBlockers(tripId: string): Promise<TripIdeaBlockerCounts>;
  // Spec 164: places saved on each of these trips, one grouped read.
  countPlaces(tripIds: string[]): Promise<Record<string, number>>;
  create(trip: TripWrite, creatorId: string): Promise<TripEntity>;
  // Returns the storage keys of the attachments that went with it (spec 152 FR 18; the caller deletes the files).
  deleteById(id: string): Promise<string[]>;
  deleteByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  // Spec 145 FR 4: IN_PROGRESS trips where `userId` is a MEMBER traveler who did not turn the mode off, ONE query,
  // `startDate` descending then `id`.
  findActiveTravelModeTrips(userId: string): Promise<TripEntity[]>;
  // Spec 154 FR 1: the light rows of the trips where `userId` travels as a MEMBER and that can show on the Home, with
  // the status and date conditions applied in SQL.
  findById(id: string): Promise<null | TripEntity>;
  findHomeCandidates(
    userId: string,
    owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[],
    today: string,
  ): Promise<HomeCandidate[]>;
  // Spec 148: the trips of a comparison in ONE query (no access check: the use case filters).
  findByIds(ids: string[]): Promise<TripEntity[]>;
  // Spec 144: name, color and icon of the trips, one query.
  findGuestNames(
    owner: OwnerType,
    ownerId: string,
    prefix: string,
    limit: number,
  ): Promise<string[]>;
  findLookups(ids: string[]): Promise<TripLookup[]>;
  list(params: TripListParams): Promise<TripPage>;
  listCandidates(params: TripCandidatesParams): Promise<TripPage>;
  // Spec 154 FR 16: the per-user dismissal of the Home card (`null` clears it).
  setHomeDismissed(tripId: string, userId: string, at: Date | null): Promise<void>;
  // Spec 145 FR 2: the per-user flag of the MEMBER traveler row.
  setTravelModeOff(tripId: string, userId: string, off: boolean): Promise<void>;
  // Spec 146 FR 6: when set, budget lines of other categories are removed in the same transaction (a move to a family).
  update(
    id: string,
    trip: TripWrite,
    changedStatus: boolean,
    keepBudgetCategoryIds?: string[],
  ): Promise<TripEntity>;
}
export interface TripPage {
  hasMore: boolean;
  items: TripEntity[];
}
