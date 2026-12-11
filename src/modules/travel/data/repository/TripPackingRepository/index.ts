import { Inject, Injectable } from '@nestjs/common';

import { Database } from '@shared/infra/db/Database';
import {
  ITripPackingDatasource,
  TripPackingItemRow,
} from '@travel/data/repository/datasource/ITripPackingDatasource';
import {
  NewPackingItem,
  PackingCategoryRow,
  PackingItemChanges,
  PackingScope,
  TripPackingItemEntity,
} from '@travel/domain/entity/TripPackingItemEntity';
import { PackingQuantityMode } from '@travel/domain/enum';
import { ITripPackingRepository } from '@travel/domain/repository';

export function toPackingEntity(row: TripPackingItemRow): TripPackingItemEntity {
  return {
    category: row.category,
    categoryKey: row.category_key,
    createdAt: row.created_at,
    createdBy: row.created_by,
    id: row.id,
    name: row.name,
    nameKey: row.name_key,
    notes: row.notes,
    packedAt: row.packed_at,
    packedBy: row.packed_by,
    quantity: row.quantity,
    quantityMax: row.quantity_max,
    quantityMode: row.quantity_mode as PackingQuantityMode,
    toBuy: row.to_buy,
    travelerId: row.traveler_id,
    tripId: row.trip_id,
    updatedAt: row.updated_at,
  };
}

@Injectable()
export class TripPackingRepository implements ITripPackingRepository {
  constructor(
    @Inject('ITripPackingDatasource') private readonly datasource: ITripPackingDatasource,
    private readonly db: Database,
  ) {}

  async countByTrip(tripId: string): Promise<number> {
    return this.datasource.countByTrip(tripId);
  }

  async countCategories(tripId: string): Promise<PackingCategoryRow[]> {
    return this.datasource.countCategories(tripId);
  }

  async createMany(
    tripId: string,
    items: NewPackingItem[],
    userId: string,
  ): Promise<TripPackingItemEntity[]> {
    if (items.length === 0) {
      return [];
    }

    const rows = await this.datasource.createMany(
      items.map((item) => ({
        category: item.category,
        category_key: item.categoryKey,
        created_by: userId,
        name: item.name,
        name_key: item.nameKey,
        notes: item.notes,
        quantity: item.quantity,
        quantity_max: item.quantityMax,
        quantity_mode: item.quantityMode,
        to_buy: item.toBuy,
        traveler_id: item.travelerId,
        trip_id: tripId,
      })),
    );

    return rows.map(toPackingEntity);
  }

  async deleteById(id: string): Promise<void> {
    await this.datasource.deleteById(id);
  }

  async findById(id: string): Promise<null | TripPackingItemEntity> {
    const row = await this.datasource.findById(id);

    return row ? toPackingEntity(row) : null;
  }

  async listByTrip(tripId: string): Promise<TripPackingItemEntity[]> {
    return (await this.datasource.listByTrip(tripId)).map(toPackingEntity);
  }

  async renameCategory(
    tripId: string,
    fromKey: string,
    to: { category: string; categoryKey: string },
  ): Promise<{ ids: string[] }> {
    return { ids: await this.datasource.renameCategory(tripId, fromKey, to) };
  }

  async setPacked(id: string, userId: null | string): Promise<TripPackingItemEntity> {
    return toPackingEntity(await this.datasource.setPacked(id, userId));
  }

  async unpack(tripId: string, scope: PackingScope): Promise<number> {
    return this.datasource.unpack(tripId, scope);
  }

  async update(id: string, changes: PackingItemChanges): Promise<TripPackingItemEntity> {
    return toPackingEntity(
      await this.datasource.update(id, {
        ...(changes.category === undefined ? {} : { category: changes.category }),
        ...(changes.categoryKey === undefined ? {} : { category_key: changes.categoryKey }),
        ...(changes.name === undefined ? {} : { name: changes.name }),
        ...(changes.nameKey === undefined ? {} : { name_key: changes.nameKey }),
        ...(changes.notes === undefined ? {} : { notes: changes.notes }),
        ...(changes.quantity === undefined ? {} : { quantity: changes.quantity }),
        ...(changes.quantityMax === undefined ? {} : { quantity_max: changes.quantityMax }),
        ...(changes.quantityMode === undefined ? {} : { quantity_mode: changes.quantityMode }),
        ...(changes.toBuy === undefined ? {} : { to_buy: changes.toBuy }),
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
