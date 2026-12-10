import { Inject, Injectable } from '@nestjs/common';

import { Database } from '@shared/infra/db/Database';
import {
  ITripItineraryDatasource,
  TripItineraryDayRow,
  TripItineraryItemRow,
} from '@travel/data/repository/datasource/ITripItineraryDatasource';
import { TripItineraryDayEntity } from '@travel/domain/entity/TripItineraryDayEntity';
import {
  BookingItemWrite,
  TripItineraryItemEntity,
  TripItineraryItemWrite,
} from '@travel/domain/entity/TripItineraryItemEntity';
import { TripBookingEvent, TripItineraryItemKind } from '@travel/domain/enum';
import { ITripItineraryRepository } from '@travel/domain/repository';

function fromTime(value: Date | null): null | string {
  return value === null ? null : value.toISOString().slice(11, 16);
}
function toData(item: TripItineraryItemWrite) {
  return {
    day: toDate(item.day),
    end_time: toTime(item.endTime),
    notes: item.notes,
    place_id: item.placeId,
    start_time: toTime(item.startTime),
    title: item.title,
  };
}
function toDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}
function toDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}
function toDayEntity(row: TripItineraryDayRow): TripItineraryDayEntity {
  return {
    date: toDay(row.date),
    destinationId: row.destination_id,
    id: row.id,
    title: row.title,
    tripId: row.trip_id,
  };
}
function toEntity(row: TripItineraryItemRow): TripItineraryItemEntity {
  return {
    bookingEvent: row.booking_event as null | TripBookingEvent,
    bookingId: row.booking_id,
    day: toDay(row.day),
    endTime: fromTime(row.end_time),
    id: row.id,
    kind: row.kind as TripItineraryItemKind,
    notes: row.notes,
    placeId: row.place_id,
    position: row.position,
    startTime: fromTime(row.start_time),
    title: row.title,
    tripId: row.trip_id,
    updatedAt: row.updated_at,
  };
}
function toTime(value: null | string): Date | null {
  return value === null ? null : new Date(`1970-01-01T${value}:00.000Z`);
}

@Injectable()
export class TripItineraryRepository implements ITripItineraryRepository {
  constructor(
    @Inject('ITripItineraryDatasource') private readonly datasource: ITripItineraryDatasource,
    private readonly db: Database,
  ) {}

  async countByDay(tripId: string, day: string): Promise<number> {
    return this.datasource.countByDay(tripId, toDate(day));
  }

  async countByTrip(tripId: string): Promise<number> {
    return this.datasource.countByTrip(tripId);
  }

  async createBookingItem(
    tripId: string,
    item: BookingItemWrite,
    creatorId: null | string,
  ): Promise<TripItineraryItemEntity> {
    const day = toDate(item.day);

    return toEntity(
      await this.datasource.createItem({
        booking_event: item.bookingEvent,
        booking_id: item.bookingId,
        created_by: creatorId,
        day,
        kind: TripItineraryItemKind.BOOKING,
        position: await this.datasource.countAllByDay(tripId, day),
        start_time: toTime(item.startTime),
        trip_id: tripId,
      }),
    );
  }

  async createItem(
    tripId: string,
    item: TripItineraryItemWrite,
    creatorId: string,
  ): Promise<TripItineraryItemEntity> {
    const position = await this.datasource.countAllByDay(tripId, toDate(item.day));

    return toEntity(
      await this.datasource.createItem({
        ...toData(item),
        created_by: creatorId,
        kind: item.kind,
        position,
        trip_id: tripId,
      }),
    );
  }

  async deleteDay(tripId: string, date: string): Promise<void> {
    await this.datasource.deleteDay(tripId, toDate(date));
  }

  async deleteItem(id: string): Promise<void> {
    await this.datasource.deleteItem(id);
  }

  async deleteItems(ids: string[]): Promise<void> {
    if (ids.length > 0) {
      await this.datasource.deleteItems(ids);
    }
  }

  async findItem(id: string): Promise<null | TripItineraryItemEntity> {
    const row = await this.datasource.findItem(id);

    return row ? toEntity(row) : null;
  }

  async listDays(tripId: string): Promise<TripItineraryDayEntity[]> {
    return (await this.datasource.listDays(tripId)).map(toDayEntity);
  }

  async listItems(tripId: string): Promise<TripItineraryItemEntity[]> {
    return (await this.datasource.listItems(tripId)).map(toEntity);
  }

  async moveBookingItem(
    id: string,
    day: string,
    startTime: null | string,
  ): Promise<TripItineraryItemEntity> {
    const current = await this.datasource.findItem(id);
    const position = current
      ? await this.datasource.countAllByDay(current.trip_id, toDate(day))
      : 0;

    return toEntity(
      await this.datasource.updateItem(id, {
        day: toDate(day),
        position,
        start_time: toTime(startTime),
      }),
    );
  }

  async saveItem(id: string, item: TripItineraryItemWrite): Promise<TripItineraryItemEntity> {
    const current = await this.datasource.findItem(id);
    const moved = current !== null && toDay(current.day) !== item.day;
    const position = moved
      ? await this.datasource.countAllByDay(current.trip_id, toDate(item.day))
      : undefined;

    return toEntity(
      await this.datasource.updateItem(id, {
        ...toData(item),
        ...(position === undefined ? {} : { position }),
      }),
    );
  }

  async setOrder(itemIds: string[]): Promise<void> {
    await this.datasource.setOrder(itemIds);
  }

  async upsertDay(
    tripId: string,
    date: string,
    settings: { destinationId: null | string; title: null | string },
  ): Promise<TripItineraryDayEntity> {
    return toDayEntity(
      await this.datasource.upsertDay(tripId, toDate(date), {
        destination_id: settings.destinationId,
        title: settings.title,
      }),
    );
  }

  async withTripLock<T>(tripId: string, work: () => Promise<T>): Promise<T> {
    return this.db.runInTransaction(async () => {
      await this.datasource.lockTrip(tripId);

      return work();
    });
  }
}
