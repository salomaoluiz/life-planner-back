import { Injectable } from '@nestjs/common';

import { OwnerType, Prisma } from '@db/client';
import { Database } from '@shared/infra/db/Database';
import {
  ITripPlaceDatasource,
  TripPlaceRow,
  VISITED_PLACE_INCLUDE,
  VisitedPlaceRow,
} from '@travel/data/repository/datasource/ITripPlaceDatasource';

@Injectable()
export class TripPlaceDatasource implements ITripPlaceDatasource {
  constructor(private readonly db: Database) {}

  async countByTrip(tripId: string): Promise<number> {
    return this.db.client.tripPlace.count({ where: { trip_id: tripId } });
  }

  async create(data: Prisma.TripPlaceUncheckedCreateInput): Promise<TripPlaceRow> {
    return this.db.client.tripPlace.create({ data });
  }

  async deleteById(id: string): Promise<void> {
    await this.db.client.tripPlace.delete({ where: { id } });
  }

  async findById(id: string): Promise<null | TripPlaceRow> {
    return this.db.client.tripPlace.findUnique({ where: { id } });
  }

  async listByTrip(tripId: string): Promise<TripPlaceRow[]> {
    return this.db.client.tripPlace.findMany({
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
      where: { trip_id: tripId },
    });
  }

  // Spec 149 FR 19: every visited place of the trips of the owners, ONE query (the use case filters and pages).
  async listVisited(owners: { owner: OwnerType; ownerId: string }[]): Promise<VisitedPlaceRow[]> {
    return this.db.client.tripPlace.findMany({
      include: VISITED_PLACE_INCLUDE,
      relationLoadStrategy: 'join',
      where: {
        trip: { OR: owners.map((item) => ({ owner: item.owner, owner_id: item.ownerId })) },
        visited_on: { not: null },
      },
    });
  }

  async update(id: string, data: Prisma.TripPlaceUncheckedUpdateInput): Promise<TripPlaceRow> {
    return this.db.client.tripPlace.update({ data, where: { id } });
  }
}
