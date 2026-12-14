import { Injectable } from '@nestjs/common';

import { Prisma } from '@db/client';
import { Database } from '@shared/infra/db/Database';
import {
  ITripPackingDatasource,
  PackingCategoryCountRow,
  TripPackingItemRow,
} from '@travel/data/repository/datasource/ITripPackingDatasource';

@Injectable()
export class TripPackingDatasource implements ITripPackingDatasource {
  constructor(private readonly db: Database) {}

  async countByTrip(tripId: string): Promise<number> {
    return this.db.client.tripPackingItem.count({ where: { trip_id: tripId } });
  }

  // Spec 156 section 7: ONE grouped statement; the shown text is the most recent spelling of each key.
  async countCategories(tripId: string): Promise<PackingCategoryCountRow[]> {
    return this.db.client.$queryRaw<PackingCategoryCountRow[]>(
      Prisma.sql`SELECT "category_key" AS "categoryKey",
        (array_agg("category" ORDER BY "updated_at" DESC))[1] AS "category",
        COUNT(*)::int AS "total",
        COUNT("packed_at")::int AS "packed",
        COUNT(*) FILTER (WHERE "to_buy")::int AS "toBuy"
      FROM "trip_packing_items" WHERE "trip_id" = ${tripId} GROUP BY "category_key"`,
    );
  }

  // One multi-row insert; `createManyAndReturn` gives the rows back in the same statement.
  async createMany(data: Prisma.TripPackingItemCreateManyInput[]): Promise<TripPackingItemRow[]> {
    return this.db.client.tripPackingItem.createManyAndReturn({ data });
  }

  async deleteById(id: string): Promise<void> {
    await this.db.client.tripPackingItem.delete({ where: { id } });
  }

  async findById(id: string): Promise<null | TripPackingItemRow> {
    return this.db.client.tripPackingItem.findUnique({ where: { id } });
  }

  async listByTrip(tripId: string): Promise<TripPackingItemRow[]> {
    return this.db.client.tripPackingItem.findMany({
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
      where: { trip_id: tripId },
    });
  }

  // Only inside a transaction (two concurrent applies cannot exceed the limit or repeat an item).
  async lockTrip(tripId: string): Promise<void> {
    await this.db.client.$queryRaw(
      Prisma.sql`SELECT "id" FROM "trips" WHERE "id" = ${tripId} FOR UPDATE`,
    );
  }

  // One UPDATE; returns the ids of the items that moved.
  async renameCategory(
    tripId: string,
    fromKey: string,
    to: { category: string; categoryKey: string },
  ): Promise<string[]> {
    const rows = await this.db.client.tripPackingItem.updateManyAndReturn({
      data: { category: to.category, category_key: to.categoryKey },
      select: { id: true },
      where: { category_key: fromKey, trip_id: tripId },
    });

    return rows.map((row) => row.id);
  }

  // Ticking keeps the first `packed_by`/`packed_at` (the update only touches an unpacked item); unticking clears both.
  async setPacked(id: string, userId: null | string): Promise<TripPackingItemRow> {
    if (userId === null) {
      return this.db.client.tripPackingItem.update({
        data: { packed_at: null, packed_by: null },
        where: { id },
      });
    }

    await this.db.client.tripPackingItem.updateMany({
      data: { packed_at: new Date(), packed_by: userId },
      where: { id, packed_at: null },
    });

    return this.db.client.tripPackingItem.findUniqueOrThrow({ where: { id } });
  }

  async unpack(tripId: string, travelerId: null | string | undefined): Promise<number> {
    const result = await this.db.client.tripPackingItem.updateMany({
      data: { packed_at: null, packed_by: null },
      where: {
        packed_at: { not: null },
        trip_id: tripId,
        ...(travelerId === undefined ? {} : { traveler_id: travelerId }),
      },
    });

    return result.count;
  }

  async update(
    id: string,
    data: Prisma.TripPackingItemUncheckedUpdateInput,
  ): Promise<TripPackingItemRow> {
    return this.db.client.tripPackingItem.update({ data, where: { id } });
  }
}
