import { Inject, Injectable } from '@nestjs/common';

import { Prisma } from '@db/client';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  ITripPlaceDatasource,
  TripPlaceRow,
  VisitedPlaceRow,
} from '@travel/data/repository/datasource/ITripPlaceDatasource';
import {
  PlaceVisit,
  TripPlaceEntity,
  TripPlaceWrite,
  VisitedPlaceEntity,
} from '@travel/domain/entity/TripPlaceEntity';
import { TripPlacePriority } from '@travel/domain/enum';
import { ITripPlaceRepository } from '@travel/domain/repository';

function day(date: Date): string {
  return date.toISOString().slice(0, 10);
}
function toData(place: TripPlaceWrite) {
  return {
    address: place.address,
    category_id: place.categoryId,
    cost_amount: place.cost ? BigInt(place.cost.amount) : null,
    cost_currency: place.cost ? place.cost.currency : null,
    destination_id: place.destinationId,
    maps_url: place.mapsUrl,
    name: place.name,
    notes: place.notes,
    opening_hours: place.openingHours,
    priority: place.priority,
  };
}
function toEntity(row: TripPlaceRow): TripPlaceEntity {
  return {
    address: row.address,
    categoryId: row.category_id,
    cost:
      row.cost_amount === null || row.cost_currency === null
        ? null
        : { amount: Number(row.cost_amount), currency: row.cost_currency },
    destinationId: row.destination_id,
    id: row.id,
    mapsUrl: row.maps_url,
    name: row.name,
    notes: row.notes,
    openingHours: row.opening_hours,
    priority: row.priority as TripPlacePriority,
    tripId: row.trip_id,
    visit: row.visited_on
      ? { rating: row.rating, recommend: row.recommend, visitedOn: day(row.visited_on) }
      : null,
  };
}
function toVisited(row: VisitedPlaceRow): VisitedPlaceEntity {
  return {
    ...toEntity(row),
    categoryKey: row.category?.name_key ?? null,
    countryCode: row.destination?.country_code ?? row.trip.destinations[0]?.country_code ?? '',
    destinationName: row.destination?.name ?? '',
    tripName: row.trip.name,
    tripOwner: row.trip.owner as OwnerType,
    tripOwnerId: row.trip.owner_id,
  };
}

@Injectable()
export class TripPlaceRepository implements ITripPlaceRepository {
  constructor(@Inject('ITripPlaceDatasource') private readonly datasource: ITripPlaceDatasource) {}

  async clearVisit(id: string): Promise<TripPlaceEntity> {
    return toEntity(
      await this.datasource.update(id, { rating: null, recommend: null, visited_on: null }),
    );
  }

  async countByTrip(tripId: string): Promise<number> {
    return this.datasource.countByTrip(tripId);
  }

  async create(tripId: string, place: TripPlaceWrite, creatorId: string): Promise<TripPlaceEntity> {
    const data: Prisma.TripPlaceUncheckedCreateInput = {
      ...toData(place),
      created_by: creatorId,
      trip_id: tripId,
    };

    return toEntity(await this.datasource.create(data));
  }

  async deleteById(id: string): Promise<void> {
    await this.datasource.deleteById(id);
  }

  async findById(id: string): Promise<null | TripPlaceEntity> {
    const row = await this.datasource.findById(id);

    return row ? toEntity(row) : null;
  }

  async listByTrip(tripId: string): Promise<TripPlaceEntity[]> {
    return (await this.datasource.listByTrip(tripId)).map(toEntity);
  }

  async listVisited(
    owners: { owner: OwnerType; ownerId: string }[],
  ): Promise<VisitedPlaceEntity[]> {
    return (await this.datasource.listVisited(owners)).map(toVisited);
  }

  async setVisit(id: string, visit: PlaceVisit): Promise<TripPlaceEntity> {
    return toEntity(
      await this.datasource.update(id, {
        rating: visit.rating,
        recommend: visit.recommend,
        visited_on: new Date(`${visit.visitedOn}T00:00:00.000Z`),
      }),
    );
  }

  async update(id: string, place: TripPlaceWrite): Promise<TripPlaceEntity> {
    return toEntity(await this.datasource.update(id, toData(place)));
  }
}
