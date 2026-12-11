import { Injectable } from '@nestjs/common';

import { OwnerType, Prisma } from '@db/client';
import { Database } from '@shared/infra/db/Database';
import {
  ITripChecklistTemplateDatasource,
  TripChecklistTemplateItemData,
  TripChecklistTemplateRow,
  TripChecklistTemplateSummaryRow,
} from '@travel/data/repository/datasource/ITripChecklistTemplateDatasource';

const WITH_ITEMS = {
  items: { orderBy: { position: 'asc' } },
} satisfies Prisma.TripChecklistTemplateInclude;

@Injectable()
export class TripChecklistTemplateDatasource implements ITripChecklistTemplateDatasource {
  constructor(private readonly db: Database) {}

  async countByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    return this.db.client.tripChecklistTemplate.count({ where: { owner, owner_id: ownerId } });
  }

  async create(
    data: Prisma.TripChecklistTemplateUncheckedCreateInput,
  ): Promise<TripChecklistTemplateRow> {
    return this.db.client.tripChecklistTemplate.create({ data, include: WITH_ITEMS });
  }

  async deleteById(id: string): Promise<void> {
    await this.db.client.tripChecklistTemplate.delete({ where: { id } });
  }

  async deleteByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    const result = await this.db.client.tripChecklistTemplate.deleteMany({
      where: { owner, owner_id: ownerId },
    });

    return result.count;
  }

  async findById(id: string): Promise<null | TripChecklistTemplateRow> {
    return this.db.client.tripChecklistTemplate.findUnique({ include: WITH_ITEMS, where: { id } });
  }

  async findByNameKey(
    owner: OwnerType,
    ownerId: string,
    nameKey: string,
  ): Promise<null | TripChecklistTemplateRow> {
    return this.db.client.tripChecklistTemplate.findFirst({
      include: WITH_ITEMS,
      where: { name_key: nameKey, owner, owner_id: ownerId },
    });
  }

  async listSummaries(
    owners: { owner: OwnerType; ownerId: string }[],
  ): Promise<TripChecklistTemplateSummaryRow[]> {
    if (owners.length === 0) {
      return [];
    }

    const rows = await this.db.client.tripChecklistTemplate.findMany({
      include: { _count: { select: { items: true } } },
      orderBy: [{ name_key: 'asc' }, { id: 'asc' }],
      where: { OR: owners.map((entry) => ({ owner: entry.owner, owner_id: entry.ownerId })) },
    });

    return rows.map((row) => ({
      id: row.id,
      itemCount: row._count.items,
      name: row.name,
      name_key: row.name_key,
      owner: row.owner,
      owner_id: row.owner_id,
    }));
  }

  // The name and the whole item list in one write: the old items go and the new ones take positions 0..n-1.
  async replace(
    id: string,
    data: { items?: TripChecklistTemplateItemData[]; name?: string; name_key?: string },
  ): Promise<TripChecklistTemplateRow> {
    return this.db.client.tripChecklistTemplate.update({
      data: {
        ...(data.name === undefined ? {} : { name: data.name }),
        ...(data.name_key === undefined ? {} : { name_key: data.name_key }),
        ...(data.items === undefined
          ? {}
          : {
              items: {
                create: data.items,
                deleteMany: {},
              },
            }),
      },
      include: WITH_ITEMS,
      where: { id },
    });
  }
}
