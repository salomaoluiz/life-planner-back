import { Injectable } from '@nestjs/common';

import { Prisma } from '@db/client';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Database } from '@shared/infra/db/Database';
import {
  ITripBookingAttachmentDatasource,
  TripBookingAttachmentRow,
} from '@travel/data/repository/datasource/ITripBookingAttachmentDatasource';

const INCLUDE = { uploader: { select: { id: true, name: true } } } as const;
const KEY_BATCH = 1000;

@Injectable()
export class TripBookingAttachmentDatasource implements ITripBookingAttachmentDatasource {
  constructor(private readonly db: Database) {}

  // One grouped statement; `trips.owner*` carries the owner (FR 4).
  async bytesByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    const [row] = await this.db.client.$queryRaw<{ total: bigint | null }[]>(
      Prisma.sql`SELECT SUM(a."size_bytes" + a."thumb_size_bytes") AS total FROM "trip_booking_attachments" a JOIN "trips" t ON t."id" = a."trip_id" WHERE t."owner"::text = ${owner} AND t."owner_id" = ${ownerId}`,
    );

    return Number(row?.total ?? 0);
  }

  async count(bookingId: string): Promise<number> {
    return this.db.client.tripBookingAttachment.count({ where: { booking_id: bookingId } });
  }

  async countByBookings(bookingIds: string[]): Promise<{ booking_id: string; count: number }[]> {
    if (bookingIds.length === 0) {
      return [];
    }

    const groups = await this.db.client.tripBookingAttachment.groupBy({
      _count: { _all: true },
      by: ['booking_id'],
      where: { booking_id: { in: bookingIds } },
    });

    return groups.map((group) => ({ booking_id: group.booking_id, count: group._count._all }));
  }

  async delete(id: string): Promise<null | TripBookingAttachmentRow> {
    const row = await this.findById(id);

    if (!row) {
      return null;
    }

    await this.db.client.tripBookingAttachment.delete({ where: { id } });

    return row;
  }

  async existingStorageKeys(keys: string[]): Promise<string[]> {
    const found: string[] = [];

    for (let start = 0; start < keys.length; start += KEY_BATCH) {
      const batch = keys.slice(start, start + KEY_BATCH);
      const rows = await this.db.client.tripBookingAttachment.findMany({
        select: { storage_key: true, thumb_key: true },
        where: { OR: [{ storage_key: { in: batch } }, { thumb_key: { in: batch } }] },
      });

      for (const row of rows) {
        found.push(row.storage_key);

        if (row.thumb_key) {
          found.push(row.thumb_key);
        }
      }
    }

    return found;
  }

  async findById(id: string): Promise<null | TripBookingAttachmentRow> {
    return this.db.client.tripBookingAttachment.findUnique({ include: INCLUDE, where: { id } });
  }

  async insert(
    data: Omit<Prisma.TripBookingAttachmentUncheckedCreateInput, 'position'>,
  ): Promise<TripBookingAttachmentRow> {
    const last = await this.db.client.tripBookingAttachment.aggregate({
      _max: { position: true },
      where: { booking_id: data.booking_id },
    });

    return this.db.client.tripBookingAttachment.create({
      data: { ...data, position: (last._max.position ?? -1) + 1 },
      include: INCLUDE,
    });
  }

  async list(bookingId: string): Promise<TripBookingAttachmentRow[]> {
    return this.db.client.tripBookingAttachment.findMany({
      include: INCLUDE,
      orderBy: { position: 'asc' },
      where: { booking_id: bookingId },
    });
  }

  // Spec 152 FR 11 (d): two uploads of the same owner cannot both pass the quota. Only inside a transaction.
  async lockOwnerFiles(owner: OwnerType, ownerId: string): Promise<void> {
    // `$executeRaw`: the lock function returns `void`, which `$queryRaw` cannot read.
    await this.db.client.$executeRaw(
      Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`files:${owner}:${ownerId}`}))`,
    );
  }

  async lockTrip(tripId: string): Promise<void> {
    await this.db.client.$queryRaw(
      Prisma.sql`SELECT "id" FROM "trips" WHERE "id" = ${tripId} FOR UPDATE`,
    );
  }

  async rename(id: string, name: string): Promise<TripBookingAttachmentRow> {
    return this.db.client.tripBookingAttachment.update({
      data: { name },
      include: INCLUDE,
      where: { id },
    });
  }

  // Positions 0..n-1 in the order of `ids`, ONE statement (the unique constraint is deferred).
  async setOrder(bookingId: string, ids: string[]): Promise<void> {
    if (ids.length === 0) {
      return;
    }

    const values = Prisma.join(ids.map((id, position) => Prisma.sql`(${id}, ${position}::int)`));

    await this.db.client.$executeRaw(
      Prisma.sql`UPDATE "trip_booking_attachments" AS a SET "position" = v."position" FROM (VALUES ${values}) AS v("id", "position") WHERE a."id" = v."id" AND a."booking_id" = ${bookingId}`,
    );
  }
}
