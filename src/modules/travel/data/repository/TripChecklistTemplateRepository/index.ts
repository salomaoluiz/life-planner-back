import { Inject, Injectable } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  ITripChecklistTemplateDatasource,
  TripChecklistTemplateRow,
} from '@travel/data/repository/datasource/ITripChecklistTemplateDatasource';
import {
  NewChecklistTemplate,
  TemplateItem,
  TripChecklistTemplateEntity,
  TripChecklistTemplateSummary,
} from '@travel/domain/entity/TripChecklistTemplateEntity';
import { ITripChecklistTemplateRepository } from '@travel/domain/repository';

type OwnerRef = { owner: OwnerType; ownerId: string };

function toEntity(row: TripChecklistTemplateRow): TripChecklistTemplateEntity {
  return {
    id: row.id,
    items: row.items.map((item) => ({
      daysBefore: item.days_before,
      group: item.group as TemplateItem['group'],
      notes: item.notes,
      perTraveler: item.per_traveler,
      title: item.title,
    })),
    name: row.name,
    nameKey: row.name_key,
    owner: row.owner as OwnerType,
    ownerId: row.owner_id,
  };
}
function toItemData(items: TemplateItem[]) {
  return items.map((item, position) => ({
    days_before: item.daysBefore,
    group: item.group,
    notes: item.notes,
    per_traveler: item.perTraveler,
    position,
    title: item.title,
  }));
}

@Injectable()
export class TripChecklistTemplateRepository implements ITripChecklistTemplateRepository {
  constructor(
    @Inject('ITripChecklistTemplateDatasource')
    private readonly datasource: ITripChecklistTemplateDatasource,
  ) {}

  async countByOwner(owner: OwnerRef): Promise<number> {
    return this.datasource.countByOwner(owner.owner, owner.ownerId);
  }

  async create(template: NewChecklistTemplate): Promise<TripChecklistTemplateEntity> {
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

  async findById(id: string): Promise<null | TripChecklistTemplateEntity> {
    const row = await this.datasource.findById(id);

    return row ? toEntity(row) : null;
  }

  async findByNameKey(
    owner: OwnerRef,
    nameKey: string,
  ): Promise<null | TripChecklistTemplateEntity> {
    const row = await this.datasource.findByNameKey(owner.owner, owner.ownerId, nameKey);

    return row ? toEntity(row) : null;
  }

  async listSummaries(owners: OwnerRef[]): Promise<TripChecklistTemplateSummary[]> {
    return (await this.datasource.listSummaries(owners)).map((row) => ({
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
    changes: { items?: TemplateItem[]; name?: string; nameKey?: string },
  ): Promise<TripChecklistTemplateEntity> {
    return toEntity(
      await this.datasource.replace(id, {
        ...(changes.items === undefined ? {} : { items: toItemData(changes.items) }),
        ...(changes.name === undefined ? {} : { name: changes.name }),
        ...(changes.nameKey === undefined ? {} : { name_key: changes.nameKey }),
      }),
    );
  }
}
