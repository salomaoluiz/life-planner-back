import { Injectable } from '@nestjs/common';

import { Prisma } from '@db/client';
import { Database } from '@shared/infra/db/Database';
import {
  ITripBookingDatasource,
  TripBookingRow,
} from '@travel/data/repository/datasource/ITripBookingDatasource';

type AttachmentKeys = { storage_key: string; thumb_key: null | string };

function flattenKeys(rows: AttachmentKeys[]): string[] {
  return rows.flatMap((row) =>
    row.thumb_key ? [row.storage_key, row.thumb_key] : [row.storage_key],
  );
}

const INCLUDE = { travelers: { select: { traveler_id: true } } } as const;

@Injectable()
export class TripBookingDatasource implements ITripBookingDatasource {
  constructor(private readonly db: Database) {}

  async count(tripId: string): Promise<number> {
    return this.db.client.tripBooking.count({ where: { trip_id: tripId } });
  }

  async create(
    data: Prisma.TripBookingUncheckedCreateInput,
    travelerIds: string[],
  ): Promise<TripBookingRow> {
    return this.db.client.tripBooking.create({
      data: {
        ...data,
        travelers: { create: travelerIds.map((traveler_id) => ({ traveler_id })) },
      },
      include: INCLUDE,
    });
  }

  // Spec 152 FR 18: the attachment keys are read (and locked) inside the same transaction that deletes the booking.
  async delete(id: string): Promise<string[]> {
    return this.db.client.$transaction(async (tx) => {
      const keys = await tx.$queryRaw<AttachmentKeys[]>(
        Prisma.sql`SELECT "storage_key", "thumb_key" FROM "trip_booking_attachments" WHERE "booking_id" = ${id} FOR UPDATE`,
      );

      await tx.tripBooking.delete({ where: { id } });

      return flattenKeys(keys);
    });
  }

  async findById(id: string): Promise<null | TripBookingRow> {
    return this.db.client.tripBooking.findUnique({ include: INCLUDE, where: { id } });
  }

  async list(tripId: string): Promise<TripBookingRow[]> {
    return this.db.client.tripBooking.findMany({
      include: INCLUDE,
      orderBy: [{ start_date: 'asc' }, { start_time: 'asc' }, { id: 'asc' }],
      where: { trip_id: tripId },
    });
  }

  // The traveler subset is replaced as a whole (delete + insert in one nested write).
  async update(
    id: string,
    data: Prisma.TripBookingUncheckedUpdateInput,
    travelerIds: string[],
  ): Promise<TripBookingRow> {
    return this.db.client.tripBooking.update({
      data: {
        ...data,
        travelers: {
          create: travelerIds.map((traveler_id) => ({ traveler_id })),
          deleteMany: {},
        },
      },
      include: INCLUDE,
      where: { id },
    });
  }
}
