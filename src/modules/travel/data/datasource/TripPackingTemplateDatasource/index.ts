import { Injectable } from '@nestjs/common';

import { OwnerType, Prisma } from '@db/client';
import { Database } from '@shared/infra/db/Database';
import {
  ITripPackingTemplateDatasource,
  TripPackingTemplateItemData,
  TripPackingTemplateRow,
  TripPackingTemplateSummaryRow,
} from '@travel/data/repository/datasource/ITripPackingTemplateDatasource';

const WITH_ITEMS = {
  items: { orderBy: { position: 'asc' } },
} satisfies Prisma.TripPackingTemplateInclude;

@Injectable()
export class TripPackingTemplateDatasource implements ITripPackingTemplateDatasource {
  constructor(private readonly db: Database) {}

  async countByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    return this.db.client.tripPackingTemplate.count({ where: { owner, owner_id: ownerId } });
  }

  async create(
    data: Prisma.TripPackingTemplateUncheckedCreateInput,
  ): Promise<TripPackingTemplateRow> {
    return this.db.client.tripPackingTemplate.create({ data, include: WITH_ITEMS });
  }

  async deleteById(id: string): Promise<void> {
    await this.db.client.tripPackingTemplate.delete({ where: { id } });
  }

  async deleteByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    const result = await this.db.client.tripPackingTemplate.deleteMany({
      where: { owner, owner_id: ownerId },
    });

    return result.count;
  }

  async findById(id: string): Promise<null | TripPackingTemplateRow> {
    return this.db.client.tripPackingTemplate.findUnique({ include: WITH_ITEMS, where: { id } });
  }

  async findByNameKey(
    owner: OwnerType,
    ownerId: string,
    nameKey: string,
  ): Promise<null | TripPackingTemplateRow> {
    return this.db.client.tripPackingTemplate.findFirst({
      include: WITH_ITEMS,
      where: { name_key: nameKey, owner, owner_id: ownerId },
    });
  }

  // ONE read: the item counts come with the templates; the categories are counted from the item names in memory.
  async listSummaries(
    owners: { owner: OwnerType; ownerId: string }[],
  ): Promise<TripPackingTemplateSummaryRow[]> {
    if (owners.length === 0) {
      return [];
    }

    const rows = await this.db.client.tripPackingTemplate.findMany({
      include: { items: { select: { category: true } } },
      orderBy: [{ name_key: 'asc' }, { id: 'asc' }],
      where: { OR: owners.map((entry) => ({ owner: entry.owner, owner_id: entry.ownerId })) },
    });

    return rows.map((row) => ({
      categoryCount: new Set(row.items.map((item) => item.category.toLowerCase())).size,
      id: row.id,
      itemCount: row.items.length,
      name: row.name,
      name_key: row.name_key,
      owner: row.owner,
      owner_id: row.owner_id,
    }));
  }

  // The name and the whole item list in one write: the old items go and the new ones take positions 0..n-1.
  async replace(
    id: string,
    data: { items?: TripPackingTemplateItemData[]; name?: string; name_key?: string },
  ): Promise<TripPackingTemplateRow> {
    return this.db.client.tripPackingTemplate.update({
      data: {
        ...(data.name === undefined ? {} : { name: data.name }),
        ...(data.name_key === undefined ? {} : { name_key: data.name_key }),
        ...(data.items === undefined ? {} : { items: { create: data.items, deleteMany: {} } }),
      },
      include: WITH_ITEMS,
      where: { id },
    });
  }
}
