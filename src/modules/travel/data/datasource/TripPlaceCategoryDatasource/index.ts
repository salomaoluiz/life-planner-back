import { Injectable } from '@nestjs/common';

import { OwnerType, Prisma } from '@db/client';
import { Database } from '@shared/infra/db/Database';
import {
  ITripPlaceCategoryDatasource,
  TripPlaceCategoryCountRow,
  TripPlaceCategoryCreateData,
  TripPlaceCategoryRow,
} from '@travel/data/repository/datasource/ITripPlaceCategoryDatasource';

@Injectable()
export class TripPlaceCategoryDatasource implements ITripPlaceCategoryDatasource {
  constructor(private readonly db: Database) {}

  async countByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    return this.db.client.tripPlaceCategory.count({ where: { owner, owner_id: ownerId } });
  }

  // A suggestion is created with ON CONFLICT DO NOTHING (no error inside the open transaction) and read back, so two
  // concurrent writes end up with the same row. A custom category lets the unique name violation surface.
  async create(data: TripPlaceCategoryCreateData): Promise<null | TripPlaceCategoryRow> {
    if (data.suggestion_key === null) {
      return this.db.client.tripPlaceCategory.create({ data });
    }

    await this.db.client.tripPlaceCategory.createMany({ data: [data], skipDuplicates: true });

    return this.findBySuggestionKey(data.owner, data.owner_id, data.suggestion_key);
  }

  async deleteById(id: string): Promise<void> {
    await this.db.client.tripPlaceCategory.delete({ where: { id } });
  }

  async deleteByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    const result = await this.db.client.tripPlaceCategory.deleteMany({
      where: { owner, owner_id: ownerId },
    });

    return result.count;
  }

  async findById(id: string): Promise<null | TripPlaceCategoryRow> {
    return this.db.client.tripPlaceCategory.findUnique({ where: { id } });
  }

  async findByIds(ids: string[]): Promise<TripPlaceCategoryRow[]> {
    return this.db.client.tripPlaceCategory.findMany({ where: { id: { in: ids } } });
  }

  async findByNameKey(
    owner: OwnerType,
    ownerId: string,
    nameKey: string,
  ): Promise<null | TripPlaceCategoryRow> {
    return this.db.client.tripPlaceCategory.findFirst({
      where: { archived_at: null, name_key: nameKey, owner, owner_id: ownerId },
    });
  }

  async findBySuggestionKey(
    owner: OwnerType,
    ownerId: string,
    key: string,
  ): Promise<null | TripPlaceCategoryRow> {
    return this.db.client.tripPlaceCategory.findFirst({
      where: { owner, owner_id: ownerId, suggestion_key: key },
    });
  }

  // Spec 149 FR 12: the categories of the owners and the places that use each, in two reads (rows, grouped counts).
  async listWithCounts(
    owners: { owner: OwnerType; ownerId: string }[],
  ): Promise<TripPlaceCategoryCountRow[]> {
    const rows = await this.db.client.tripPlaceCategory.findMany({
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      where: { OR: owners.map((item) => ({ owner: item.owner, owner_id: item.ownerId })) },
    });

    if (rows.length === 0) {
      return [];
    }

    const counts = await this.db.client.tripPlace.groupBy({
      _count: { _all: true },
      by: ['category_id'],
      where: { category_id: { in: rows.map((row) => row.id) } },
    });
    const byId = new Map(counts.map((item) => [item.category_id, item._count._all]));

    return rows.map((row) => ({ ...row, placeCount: byId.get(row.id) ?? 0 }));
  }

  async update(
    id: string,
    data: Prisma.TripPlaceCategoryUpdateInput,
  ): Promise<TripPlaceCategoryRow> {
    return this.db.client.tripPlaceCategory.update({ data, where: { id } });
  }
}
