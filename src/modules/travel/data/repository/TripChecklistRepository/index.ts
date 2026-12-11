import { Inject, Injectable } from '@nestjs/common';

import { Database } from '@shared/infra/db/Database';
import {
  ITripChecklistDatasource,
  TripChecklistItemRow,
} from '@travel/data/repository/datasource/ITripChecklistDatasource';
import {
  ChecklistItemChanges,
  HomeChecklistCounts,
  NewChecklistItem,
  TripChecklistItemEntity,
} from '@travel/domain/entity/TripChecklistItemEntity';
import { ITripChecklistRepository } from '@travel/domain/repository';

export function toChecklistEntity(row: TripChecklistItemRow): TripChecklistItemEntity {
  return {
    createdAt: row.created_at,
    createdBy: row.created_by,
    daysBefore: row.days_before,
    doneAt: row.done_at,
    doneBy: row.done_by,
    group: row.group as TripChecklistItemEntity['group'],
    id: row.id,
    notes: row.notes,
    title: row.title,
    titleKey: row.title_key,
    travelerId: row.traveler_id,
    tripId: row.trip_id,
  };
}

@Injectable()
export class TripChecklistRepository implements ITripChecklistRepository {
  constructor(
    @Inject('ITripChecklistDatasource') private readonly datasource: ITripChecklistDatasource,
    private readonly db: Database,
  ) {}

  async countByTrip(tripId: string): Promise<number> {
    return this.datasource.countByTrip(tripId);
  }

  async countsForTrips(
    tripIds: string[],
    today: string,
  ): Promise<Map<string, HomeChecklistCounts>> {
    const rows = await this.datasource.countsForTrips(tripIds, today);

    return new Map(
      rows.map((row) => [
        row.tripId,
        { done: row.done, late: row.late, nextDue: row.nextDue, total: row.total },
      ]),
    );
  }

  async createMany(
    tripId: string,
    items: NewChecklistItem[],
    userId: string,
  ): Promise<TripChecklistItemEntity[]> {
    if (items.length === 0) {
      return [];
    }

    const rows = await this.datasource.createMany(
      items.map((item) => ({
        created_by: userId,
        days_before: item.daysBefore,
        group: item.group,
        notes: item.notes,
        title: item.title,
        title_key: item.titleKey,
        traveler_id: item.travelerId,
        trip_id: tripId,
      })),
    );

    return rows.map(toChecklistEntity);
  }

  async deleteById(id: string): Promise<void> {
    await this.datasource.deleteById(id);
  }

  async findById(id: string): Promise<null | TripChecklistItemEntity> {
    const row = await this.datasource.findById(id);

    return row ? toChecklistEntity(row) : null;
  }

  async listByTrip(tripId: string): Promise<TripChecklistItemEntity[]> {
    return (await this.datasource.listByTrip(tripId)).map(toChecklistEntity);
  }

  async setDone(id: string, userId: null | string): Promise<TripChecklistItemEntity> {
    return toChecklistEntity(await this.datasource.setDone(id, userId));
  }

  async update(id: string, changes: ChecklistItemChanges): Promise<TripChecklistItemEntity> {
    return toChecklistEntity(
      await this.datasource.update(id, {
        ...(changes.daysBefore === undefined ? {} : { days_before: changes.daysBefore }),
        ...(changes.group === undefined ? {} : { group: changes.group }),
        ...(changes.notes === undefined ? {} : { notes: changes.notes }),
        ...(changes.title === undefined ? {} : { title: changes.title }),
        ...(changes.titleKey === undefined ? {} : { title_key: changes.titleKey }),
        ...(changes.travelerId === undefined ? {} : { traveler_id: changes.travelerId }),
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
