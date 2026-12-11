import { Injectable } from '@nestjs/common';

import { Prisma } from '@db/client';
import { Database } from '@shared/infra/db/Database';
import {
  ChecklistCountRow,
  ITripChecklistDatasource,
  TripChecklistItemRow,
} from '@travel/data/repository/datasource/ITripChecklistDatasource';

@Injectable()
export class TripChecklistDatasource implements ITripChecklistDatasource {
  constructor(private readonly db: Database) {}

  async countByTrip(tripId: string): Promise<number> {
    return this.db.client.tripChecklistItem.count({ where: { trip_id: tripId } });
  }

  // Spec 155 FR 23: ONE grouped statement; the deadline of an item is `start_date - days_before` against `today`.
  async countsForTrips(tripIds: string[], today: string): Promise<ChecklistCountRow[]> {
    if (tripIds.length === 0) {
      return [];
    }

    return this.db.client.$queryRaw<ChecklistCountRow[]>(
      Prisma.sql`SELECT i."trip_id" AS "tripId",
        COUNT(*)::int AS "total",
        COUNT(i."done_at")::int AS "done",
        COUNT(*) FILTER (WHERE i."done_at" IS NULL AND i."days_before" IS NOT NULL AND t."start_date" - i."days_before"::int < ${today}::date)::int AS "late",
        to_char(MIN(t."start_date" - i."days_before"::int) FILTER (WHERE i."done_at" IS NULL AND i."days_before" IS NOT NULL), 'YYYY-MM-DD') AS "nextDue"
      FROM "trip_checklist_items" i JOIN "trips" t ON t."id" = i."trip_id"
      WHERE i."trip_id" IN (${Prisma.join(tripIds)})
      GROUP BY i."trip_id"`,
    );
  }

  // One multi-row insert; `createManyAndReturn` gives the rows back in the same statement.
  async createMany(
    data: Prisma.TripChecklistItemCreateManyInput[],
  ): Promise<TripChecklistItemRow[]> {
    return this.db.client.tripChecklistItem.createManyAndReturn({ data });
  }

  async deleteById(id: string): Promise<void> {
    await this.db.client.tripChecklistItem.delete({ where: { id } });
  }

  async findById(id: string): Promise<null | TripChecklistItemRow> {
    return this.db.client.tripChecklistItem.findUnique({ where: { id } });
  }

  async listByTrip(tripId: string): Promise<TripChecklistItemRow[]> {
    return this.db.client.tripChecklistItem.findMany({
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

  // Ticking keeps the first `done_by`/`done_at` (the update only touches an open item); unticking clears both.
  async setDone(id: string, userId: null | string): Promise<TripChecklistItemRow> {
    if (userId === null) {
      return this.db.client.tripChecklistItem.update({
        data: { done_at: null, done_by: null },
        where: { id },
      });
    }

    await this.db.client.tripChecklistItem.updateMany({
      data: { done_at: new Date(), done_by: userId },
      where: { done_at: null, id },
    });

    return this.db.client.tripChecklistItem.findUniqueOrThrow({ where: { id } });
  }

  async update(
    id: string,
    data: Prisma.TripChecklistItemUncheckedUpdateInput,
  ): Promise<TripChecklistItemRow> {
    return this.db.client.tripChecklistItem.update({ data, where: { id } });
  }
}
