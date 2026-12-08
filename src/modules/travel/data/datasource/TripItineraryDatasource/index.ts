import { Injectable } from '@nestjs/common';

import { Prisma } from '@db/client';
import { Database } from '@shared/infra/db/Database';
import {
  ITripItineraryDatasource,
  TripItineraryDayRow,
  TripItineraryItemRow,
} from '@travel/data/repository/datasource/ITripItineraryDatasource';

@Injectable()
export class TripItineraryDatasource implements ITripItineraryDatasource {
  constructor(private readonly db: Database) {}

  async countAllByDay(tripId: string, day: Date): Promise<number> {
    return this.db.client.tripItineraryItem.count({ where: { day, trip_id: tripId } });
  }

  async countByDay(tripId: string, day: Date): Promise<number> {
    return this.db.client.tripItineraryItem.count({
      where: { day, kind: { not: 'BOOKING' }, trip_id: tripId },
    });
  }

  async countByTrip(tripId: string): Promise<number> {
    return this.db.client.tripItineraryItem.count({
      where: { kind: { not: 'BOOKING' }, trip_id: tripId },
    });
  }

  async createItem(
    data: Prisma.TripItineraryItemUncheckedCreateInput,
  ): Promise<TripItineraryItemRow> {
    return this.db.client.tripItineraryItem.create({ data });
  }

  async deleteDay(tripId: string, date: Date): Promise<void> {
    await this.db.client.tripItineraryDay.deleteMany({ where: { date, trip_id: tripId } });
  }

  async deleteItem(id: string): Promise<void> {
    await this.db.client.tripItineraryItem.delete({ where: { id } });
  }

  async deleteItems(ids: string[]): Promise<void> {
    await this.db.client.tripItineraryItem.deleteMany({ where: { id: { in: ids } } });
  }

  async findItem(id: string): Promise<null | TripItineraryItemRow> {
    return this.db.client.tripItineraryItem.findUnique({ where: { id } });
  }

  async listDays(tripId: string): Promise<TripItineraryDayRow[]> {
    return this.db.client.tripItineraryDay.findMany({
      orderBy: { date: 'asc' },
      where: { trip_id: tripId },
    });
  }

  async listItems(tripId: string): Promise<TripItineraryItemRow[]> {
    return this.db.client.tripItineraryItem.findMany({
      orderBy: [{ day: 'asc' }, { position: 'asc' }, { created_at: 'asc' }],
      where: { trip_id: tripId },
    });
  }

  // Spec 150 section 6: two concurrent drags cannot interleave. Only inside a transaction.
  async lockTrip(tripId: string): Promise<void> {
    await this.db.client.$queryRaw(
      Prisma.sql`SELECT "id" FROM "trips" WHERE "id" = ${tripId} FOR UPDATE`,
    );
  }

  // Positions 0..n-1 in the order of `itemIds`, ONE statement.
  async setOrder(itemIds: string[]): Promise<void> {
    if (itemIds.length === 0) {
      return;
    }

    const values = Prisma.join(
      itemIds.map((id, position) => Prisma.sql`(${id}, ${position}::int)`),
    );

    await this.db.client.$executeRaw(
      Prisma.sql`UPDATE "trip_itinerary_items" AS i SET "position" = v."position" FROM (VALUES ${values}) AS v("id", "position") WHERE i."id" = v."id"`,
    );
  }

  async updateItem(
    id: string,
    data: Prisma.TripItineraryItemUncheckedUpdateInput,
  ): Promise<TripItineraryItemRow> {
    return this.db.client.tripItineraryItem.update({ data, where: { id } });
  }

  async upsertDay(
    tripId: string,
    date: Date,
    data: { destination_id: null | string; title: null | string },
  ): Promise<TripItineraryDayRow> {
    return this.db.client.tripItineraryDay.upsert({
      create: { ...data, date, trip_id: tripId },
      update: data,
      where: { trip_id_date: { date, trip_id: tripId } },
    });
  }
}
