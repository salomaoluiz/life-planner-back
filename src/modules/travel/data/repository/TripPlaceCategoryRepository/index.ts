import { Inject, Injectable } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  ITripPlaceCategoryDatasource,
  TripPlaceCategoryRow,
} from '@travel/data/repository/datasource/ITripPlaceCategoryDatasource';
import {
  NewPlaceCategory,
  TripPlaceCategoryEntity,
  TripPlaceCategoryWithCount,
} from '@travel/domain/entity/TripPlaceCategoryEntity';
import { ITripPlaceCategoryRepository } from '@travel/domain/repository';

type OwnerRef = { owner: OwnerType; ownerId: string };

function toEntity(row: TripPlaceCategoryRow): TripPlaceCategoryEntity {
  return {
    archived: row.archived_at !== null,
    color: row.color,
    icon: row.icon,
    id: row.id,
    name: row.name,
    nameKey: row.name_key,
    owner: row.owner as OwnerType,
    ownerId: row.owner_id,
    suggestionKey: row.suggestion_key,
  };
}

@Injectable()
export class TripPlaceCategoryRepository implements ITripPlaceCategoryRepository {
  constructor(
    @Inject('ITripPlaceCategoryDatasource')
    private readonly datasource: ITripPlaceCategoryDatasource,
  ) {}

  async countByOwner(owner: OwnerRef): Promise<number> {
    return this.datasource.countByOwner(owner.owner, owner.ownerId);
  }

  async create(category: NewPlaceCategory): Promise<TripPlaceCategoryEntity> {
    const row = await this.datasource.create({
      color: category.color,
      icon: category.icon,
      name: category.name,
      name_key: category.nameKey,
      owner: category.owner,
      owner_id: category.ownerId,
      suggestion_key: category.suggestionKey,
    });

    if (!row) {
      throw new Error('The place category could not be created');
    }

    return toEntity(row);
  }

  async deleteById(id: string): Promise<void> {
    await this.datasource.deleteById(id);
  }

  async deleteByOwner(owner: OwnerRef): Promise<number> {
    return this.datasource.deleteByOwner(owner.owner, owner.ownerId);
  }

  async findById(id: string): Promise<null | TripPlaceCategoryEntity> {
    const row = await this.datasource.findById(id);

    return row ? toEntity(row) : null;
  }

  async findByIds(ids: string[]): Promise<TripPlaceCategoryEntity[]> {
    return (await this.datasource.findByIds(ids)).map(toEntity);
  }

  async findByNameKey(owner: OwnerRef, nameKey: string): Promise<null | TripPlaceCategoryEntity> {
    const row = await this.datasource.findByNameKey(owner.owner, owner.ownerId, nameKey);

    return row ? toEntity(row) : null;
  }

  async findBySuggestionKey(owner: OwnerRef, key: string): Promise<null | TripPlaceCategoryEntity> {
    const row = await this.datasource.findBySuggestionKey(owner.owner, owner.ownerId, key);

    return row ? toEntity(row) : null;
  }

  async listWithCounts(owners: OwnerRef[]): Promise<TripPlaceCategoryWithCount[]> {
    return (await this.datasource.listWithCounts(owners)).map((row) => ({
      ...toEntity(row),
      placeCount: row.placeCount,
    }));
  }

  async update(
    id: string,
    changes: Partial<
      Pick<TripPlaceCategoryEntity, 'archived' | 'color' | 'icon' | 'name' | 'nameKey'>
    >,
  ): Promise<TripPlaceCategoryEntity> {
    const row = await this.datasource.update(id, {
      ...(changes.archived === undefined
        ? {}
        : { archived_at: changes.archived ? new Date() : null }),
      ...(changes.color === undefined ? {} : { color: changes.color }),
      ...(changes.icon === undefined ? {} : { icon: changes.icon }),
      ...(changes.name === undefined ? {} : { name: changes.name }),
      ...(changes.nameKey === undefined ? {} : { name_key: changes.nameKey }),
    });

    return toEntity(row);
  }
}
