import { Injectable } from '@nestjs/common';

import { Prisma } from '@db/client';
import { Database } from '@shared/infra/db/Database';
import {
  ITripCalendarFeedDatasource,
  TripCalendarFeedRow,
} from '@travel/data/repository/datasource/ITripCalendarFeedDatasource';

@Injectable()
export class TripCalendarFeedDatasource implements ITripCalendarFeedDatasource {
  constructor(private readonly db: Database) {}

  async create(data: Prisma.TripCalendarFeedUncheckedCreateInput): Promise<TripCalendarFeedRow> {
    return this.db.client.tripCalendarFeed.create({ data });
  }

  async delete(tripId: string, userId: string): Promise<void> {
    await this.db.client.tripCalendarFeed.deleteMany({
      where: { trip_id: tripId, user_id: userId },
    });
  }

  async findById(id: string): Promise<null | TripCalendarFeedRow> {
    return this.db.client.tripCalendarFeed.findUnique({ where: { id } });
  }

  async findByTripAndUser(tripId: string, userId: string): Promise<null | TripCalendarFeedRow> {
    return this.db.client.tripCalendarFeed.findUnique({
      where: { trip_id_user_id: { trip_id: tripId, user_id: userId } },
    });
  }

  async rotate(id: string, now: Date): Promise<TripCalendarFeedRow> {
    return this.db.client.tripCalendarFeed.update({
      data: { rotated_at: now, version: { increment: 1 } },
      where: { id },
    });
  }

  async touchFetched(id: string, now: Date, olderThan: Date): Promise<void> {
    await this.db.client.tripCalendarFeed.updateMany({
      data: { last_fetched_at: now },
      where: { id, OR: [{ last_fetched_at: null }, { last_fetched_at: { lt: olderThan } }] },
    });
  }

  async update(
    id: string,
    data: Prisma.TripCalendarFeedUncheckedUpdateInput,
  ): Promise<TripCalendarFeedRow> {
    return this.db.client.tripCalendarFeed.update({ data, where: { id } });
  }
}
