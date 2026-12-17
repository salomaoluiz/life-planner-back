import { Inject, Injectable } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { toTripEntity } from '@travel/data/datasource/mapper/TripMapper';
import { ITripDatasource } from '@travel/data/repository/datasource/ITripDatasource';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import {
  HomeCandidate,
  TripCounts,
  TripEntity,
  TripLookup,
} from '@travel/domain/entity/TripEntity';
import { TripGroup, TripStatus } from '@travel/domain/enum';
import {
  ITripRepository,
  TripCandidatesParams,
  TripIdeaBlockerCounts,
  TripListParams,
  TripPage,
  TripWrite,
} from '@travel/domain/repository';
import { parseCursor } from '@travel/domain/service/TripRules';

@Injectable()
export class TripRepository implements ITripRepository {
  constructor(@Inject('ITripDatasource') private readonly datasource: ITripDatasource) {}

  async convertMembersToGuests(userId: string, familyId: string): Promise<number> {
    return this.datasource.convertMembersToGuests(userId, familyId);
  }

  // FR 19: the counts of the groups in one grouped query.
  async count(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Promise<TripCounts> {
    const rows = await this.datasource.count(owners);
    function of(status: string): number {
      return rows.find((row) => row.status === status)?.count ?? 0;
    }

    return {
      cancelled: of('CANCELLED'),
      ideas: of('IDEA'),
      inProgress: of('IN_PROGRESS'),
      past: of('DONE'),
      upcoming: of('PLANNING'),
    };
  }

  async countIdeaBlockers(tripId: string): Promise<TripIdeaBlockerCounts> {
    return this.datasource.countIdeaBlockers(tripId);
  }

  async countPlaces(tripIds: string[]): Promise<Record<string, number>> {
    const rows = await this.datasource.countPlaces(tripIds);

    return Object.fromEntries(rows.map((row) => [row.trip_id, row.count]));
  }

  async create(trip: TripWrite, creatorId: string): Promise<TripEntity> {
    return toTripEntity(await this.datasource.create(trip, creatorId));
  }

  async deleteById(id: string): Promise<string[]> {
    return this.datasource.deleteById(id);
  }

  async deleteByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    return this.datasource.deleteByOwner(owner, ownerId);
  }

  async findActiveTravelModeTrips(userId: string): Promise<TripEntity[]> {
    const rows = await this.datasource.findActiveTravelModeTrips(userId);

    return rows.map((row) => toTripEntity(row));
  }

  async findById(id: string): Promise<null | TripEntity> {
    const row = await this.datasource.findById(id);

    return row ? toTripEntity(row) : null;
  }

  async findByIds(ids: string[]): Promise<TripEntity[]> {
    return (await this.datasource.findByIds(ids)).map(toTripEntity);
  }

  async findGuestNames(
    owner: OwnerType,
    ownerId: string,
    prefix: string,
    limit: number,
  ): Promise<string[]> {
    return this.datasource.findGuestNames(owner, ownerId, prefix, limit);
  }

  async findHomeCandidates(
    userId: string,
    owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[],
    today: string,
  ): Promise<HomeCandidate[]> {
    const rows = await this.datasource.findHomeCandidates(userId, owners, today);

    return rows.map((row) => ({
      createdAt: row.created_at,
      dismissed: row.travelers.some((traveler) => traveler.home_dismissed_at !== null),
      endDate: row.end_date?.toISOString().slice(0, 10) ?? '',
      id: row.id,
      owner: row.owner as OwnerType,
      ownerId: row.owner_id,
      startDate: row.start_date?.toISOString().slice(0, 10) ?? '',
      status: row.status as TripStatus,
    }));
  }

  async findLookups(ids: string[]): Promise<TripLookup[]> {
    const rows = await this.datasource.findLookups(ids);

    return rows.map((row) => ({
      color: row.color,
      icon: row.icon,
      id: row.id,
      name: row.name,
      owner: OwnerType[row.owner],
      ownerId: row.owner_id,
    }));
  }

  async list(params: TripListParams): Promise<TripPage> {
    const rows = await this.datasource.list({
      cursor: params.cursor ? (parseCursor(params.group, params.cursor) ?? undefined) : undefined,
      group: params.group,
      includeCancelled: params.includeCancelled,
      limit: params.limit,
      owners: params.owners,
    });

    return {
      hasMore: rows.length > params.limit,
      items: rows.slice(0, params.limit).map(toTripEntity),
    };
  }

  async listCandidates(params: TripCandidatesParams): Promise<TripPage> {
    const parsed = params.cursor ? parseCursor(TripGroup.PAST, params.cursor) : null;
    const rows = await this.datasource.listCandidates({
      cursor: parsed ? { date: parsed.date, id: parsed.id } : undefined,
      limit: params.limit,
      owners: params.owners,
    });

    return {
      hasMore: rows.length > params.limit,
      items: rows.slice(0, params.limit).map(toTripEntity),
    };
  }

  async setHomeDismissed(tripId: string, userId: string, at: Date | null): Promise<void> {
    await this.datasource.setHomeDismissed(tripId, userId, at);
  }

  async setTravelModeOff(tripId: string, userId: string, off: boolean): Promise<void> {
    await this.datasource.setTravelModeOff(tripId, userId, off);
  }

  async update(
    id: string,
    trip: TripWrite,
    changedStatus: boolean,
    keepBudgetCategoryIds?: string[],
  ): Promise<TripEntity> {
    return toTripEntity(
      await this.datasource.update(id, trip, changedStatus, keepBudgetCategoryIds),
    );
  }
}
