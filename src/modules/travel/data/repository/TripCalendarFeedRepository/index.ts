import { Inject, Injectable } from '@nestjs/common';

import { uuidV4 } from '@shared/infra/uuid';
import {
  ITripCalendarFeedDatasource,
  TripCalendarFeedRow,
} from '@travel/data/repository/datasource/ITripCalendarFeedDatasource';
import {
  TripCalendarFeedEntity,
  TripCalendarFeedWrite,
} from '@travel/domain/entity/TripCalendarFeedEntity';
import { ITripCalendarFeedRepository } from '@travel/domain/repository';
import { CalendarLocale } from '@travel/domain/service/TripCalendarLabels';

function toData(feed: Partial<TripCalendarFeedWrite>) {
  return {
    ...(feed.includeItinerary === undefined ? {} : { include_itinerary: feed.includeItinerary }),
    ...(feed.includeTrip === undefined ? {} : { include_trip: feed.includeTrip }),
    ...(feed.locale === undefined ? {} : { locale: feed.locale }),
  };
}
function toEntity(row: TripCalendarFeedRow): TripCalendarFeedEntity {
  return {
    createdAt: row.created_at,
    id: row.id,
    includeItinerary: row.include_itinerary,
    includeTrip: row.include_trip,
    lastFetchedAt: row.last_fetched_at,
    locale: row.locale as CalendarLocale,
    rotatedAt: row.rotated_at,
    tripId: row.trip_id,
    userId: row.user_id,
    version: row.version,
  };
}

@Injectable()
export class TripCalendarFeedRepository implements ITripCalendarFeedRepository {
  constructor(
    @Inject('ITripCalendarFeedDatasource')
    private readonly datasource: ITripCalendarFeedDatasource,
  ) {}

  async create(
    tripId: string,
    userId: string,
    feed: TripCalendarFeedWrite,
  ): Promise<TripCalendarFeedEntity> {
    return toEntity(
      await this.datasource.create({
        ...toData(feed),
        id: uuidV4(),
        trip_id: tripId,
        user_id: userId,
      }),
    );
  }

  async delete(tripId: string, userId: string): Promise<void> {
    await this.datasource.delete(tripId, userId);
  }

  async findById(id: string): Promise<null | TripCalendarFeedEntity> {
    const row = await this.datasource.findById(id);

    return row ? toEntity(row) : null;
  }

  async findByTripAndUser(tripId: string, userId: string): Promise<null | TripCalendarFeedEntity> {
    const row = await this.datasource.findByTripAndUser(tripId, userId);

    return row ? toEntity(row) : null;
  }

  async rotate(id: string): Promise<TripCalendarFeedEntity> {
    return toEntity(await this.datasource.rotate(id, new Date()));
  }

  async touchFetched(id: string, now: Date, olderThan: Date): Promise<void> {
    await this.datasource.touchFetched(id, now, olderThan);
  }

  async update(id: string, feed: Partial<TripCalendarFeedWrite>): Promise<TripCalendarFeedEntity> {
    return toEntity(await this.datasource.update(id, toData(feed)));
  }
}
