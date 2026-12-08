import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripCounts, TripEntity, TripLookup } from '@travel/domain/entity/TripEntity';
import { TripGroup, TripStatus, TripTravelerKind } from '@travel/domain/enum';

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
  endDate: string;
  icon: string;
  name: string;
  owner: OwnerType;
  ownerId: string;
  // Spec 150 FR 22: items and day settings of the trip move by this many days, in the same transaction.
  shiftItineraryDays?: number;
  startDate: string;
  status: TripStatus;
  travelers: NewTripTraveler[];
}

// `hasMore`: the page was cut at the limit and another one follows it.
export interface ITripRepository {
  // Rows of `userId` in the trips of the family become GUEST rows with the user's current name (FR 18).
  convertMembersToGuests(userId: string, familyId: string): Promise<number>;
  count(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Promise<TripCounts>;
  create(trip: TripWrite, creatorId: string): Promise<TripEntity>;
  // Returns the storage keys of the attachments that went with it (spec 152 FR 18; the caller deletes the files).
  deleteById(id: string): Promise<string[]>;
  deleteByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  // Spec 145 FR 4: IN_PROGRESS trips where `userId` is a MEMBER traveler who did not turn the mode off, ONE query,
  // `startDate` descending then `id`.
  findActiveTravelModeTrips(userId: string): Promise<TripEntity[]>;
  findById(id: string): Promise<null | TripEntity>;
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
