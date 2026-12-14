import { Inject, Injectable } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  ITripPackingTemplateDatasource,
  TripPackingTemplateRow,
} from '@travel/data/repository/datasource/ITripPackingTemplateDatasource';
import {
  NewPackingTemplate,
  PackingTemplateItem,
  TripPackingTemplateEntity,
  TripPackingTemplateSummary,
} from '@travel/domain/entity/TripPackingTemplateEntity';
import { PackingQuantityMode } from '@travel/domain/enum';
import { ITripPackingTemplateRepository } from '@travel/domain/repository';

type OwnerRef = { owner: OwnerType; ownerId: string };

function toEntity(row: TripPackingTemplateRow): TripPackingTemplateEntity {
  return {
    id: row.id,
    items: row.items.map((item) => ({
      category: item.category,
      name: item.name,
      notes: item.notes,
      perTraveler: item.per_traveler,
      quantity: item.quantity,
      quantityMax: item.quantity_max,
      quantityMode: item.quantity_mode as PackingQuantityMode,
    })),
    name: row.name,
    nameKey: row.name_key,
    owner: row.owner as OwnerType,
    ownerId: row.owner_id,
  };
}
function toItemData(items: PackingTemplateItem[]) {
  return items.map((item, position) => ({
    category: item.category,
    name: item.name,
    notes: item.notes,
    per_traveler: item.perTraveler,
    position,
    quantity: item.quantity,
    quantity_max: item.quantityMax,
    quantity_mode: item.quantityMode,
  }));
}

@Injectable()
export class TripPackingTemplateRepository implements ITripPackingTemplateRepository {
  constructor(
    @Inject('ITripPackingTemplateDatasource')
    private readonly datasource: ITripPackingTemplateDatasource,
  ) {}

  async countByOwner(owner: OwnerRef): Promise<number> {
    return this.datasource.countByOwner(owner.owner, owner.ownerId);
  }

  async create(template: NewPackingTemplate): Promise<TripPackingTemplateEntity> {
    return toEntity(
      await this.datasource.create({
        created_by: template.createdBy,
        items: { create: toItemData(template.items) },
        name: template.name,
        name_key: template.nameKey,
        owner: template.owner,
        owner_id: template.ownerId,
      }),
    );
  }

  async deleteById(id: string): Promise<void> {
    await this.datasource.deleteById(id);
  }

  async deleteByOwner(owner: OwnerRef): Promise<number> {
    return this.datasource.deleteByOwner(owner.owner, owner.ownerId);
  }

  async findById(id: string): Promise<null | TripPackingTemplateEntity> {
    const row = await this.datasource.findById(id);

    return row ? toEntity(row) : null;
  }

  async findByNameKey(owner: OwnerRef, nameKey: string): Promise<null | TripPackingTemplateEntity> {
    const row = await this.datasource.findByNameKey(owner.owner, owner.ownerId, nameKey);

    return row ? toEntity(row) : null;
  }

  async listSummaries(owners: OwnerRef[]): Promise<TripPackingTemplateSummary[]> {
    return (await this.datasource.listSummaries(owners)).map((row) => ({
      categoryCount: row.categoryCount,
      id: row.id,
      itemCount: row.itemCount,
      name: row.name,
      nameKey: row.name_key,
      owner: row.owner as OwnerType,
      ownerId: row.owner_id,
    }));
  }

  async replace(
    id: string,
    changes: { items?: PackingTemplateItem[]; name?: string; nameKey?: string },
  ): Promise<TripPackingTemplateEntity> {
    return toEntity(
      await this.datasource.replace(id, {
        ...(changes.items === undefined ? {} : { items: toItemData(changes.items) }),
        ...(changes.name === undefined ? {} : { name: changes.name }),
        ...(changes.nameKey === undefined ? {} : { name_key: changes.nameKey }),
      }),
    );
  }
}
