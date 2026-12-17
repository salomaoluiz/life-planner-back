import { Prisma } from '@db/client';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripGroup } from '@travel/domain/enum';
import { TripIdeaBlockerCounts, TripWrite } from '@travel/domain/repository';
import { TripCursor, TripIdeasCursor } from '@travel/domain/service/TripRules';

export const TRIP_INCLUDE = {
  destinations: { orderBy: { position: 'asc' } },
  travelers: { include: { user: { select: { name: true } } }, orderBy: { position: 'asc' } },
} satisfies Prisma.TripInclude;

export interface ITripDatasource {
  convertMembersToGuests(userId: string, familyId: string): Promise<number>;
  count(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Promise<TripCountRow[]>;
  countIdeaBlockers(tripId: string): Promise<TripIdeaBlockerCounts>;
  countPlaces(tripIds: string[]): Promise<TripPlaceCountRow[]>;
  create(trip: TripWrite, creatorId: string): Promise<TripRow>;
  deleteById(id: string): Promise<string[]>;
  deleteByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  findActiveTravelModeTrips(userId: string): Promise<TripRow[]>;
  findById(id: string): Promise<null | TripRow>;
  findByIds(ids: string[]): Promise<TripRow[]>;
  findGuestNames(
    owner: OwnerType,
    ownerId: string,
    prefix: string,
    limit: number,
  ): Promise<string[]>;
  findHomeCandidates(
    userId: string,
    owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[],
    today: string,
  ): Promise<TripHomeRow[]>;
  findLookups(ids: string[]): Promise<TripLookupRow[]>;
  // One row more than `limit` when another page follows.
  list(query: TripListQuery): Promise<TripRow[]>;
  listCandidates(query: TripCandidatesQuery): Promise<TripRow[]>;
  setHomeDismissed(tripId: string, userId: string, at: Date | null): Promise<void>;
  setTravelModeOff(tripId: string, userId: string, off: boolean): Promise<void>;
  update(
    id: string,
    trip: TripWrite,
    changedStatus: boolean,
    keepBudgetCategoryIds?: string[],
  ): Promise<TripRow>;
}
export interface TripCandidatesQuery {
  cursor?: { date: string; id: string };
  limit: number;
  owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[];
}
export interface TripCountRow {
  count: number;
  status: string;
}
export interface TripHomeRow {
  created_at: Date;
  end_date: Date | null;
  id: string;
  owner: 'FAMILY' | 'USER';
  owner_id: string;
  start_date: Date | null;
  status: string;
  travelers: { home_dismissed_at: Date | null }[];
}
export interface TripListQuery {
  cursor?: TripCursor | TripIdeasCursor;
  group: TripGroup;
  includeCancelled: boolean;
  limit: number;
  owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[];
}
export interface TripLookupRow {
  color: string;
  icon: string;
  id: string;
  name: string;
  owner: 'FAMILY' | 'USER';
  owner_id: string;
}
export interface TripPlaceCountRow {
  count: number;
  trip_id: string;
}
export type TripRow = Prisma.TripGetPayload<{ include: typeof TRIP_INCLUDE }>;
