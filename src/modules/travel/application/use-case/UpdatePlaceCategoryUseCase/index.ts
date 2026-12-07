import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { UpdatePlaceCategoryInput, UpdatePlaceCategorySchema } from '@travel/application/dto/Place';
import { loadWritableCategory } from '@travel/application/service/PlaceCategoryAccess';
import { categoryNameInUse } from '@travel/application/service/PlaceWrite';
import { tripRefusal } from '@travel/application/service/TripAccess';
import { TripPlaceCategoryEntity } from '@travel/domain/entity/TripPlaceCategoryEntity';
import { ITripPlaceCategoryRepository } from '@travel/domain/repository';
import { placeNameKey } from '@travel/domain/service/PlaceNameKey';

// Spec 149 FR 12: rename, recolor, change the icon, archive or reactivate. An active name stays unique per owner.
export class UpdatePlaceCategoryUseCase implements UseCaseWithParams<
  UpdatePlaceCategoryInput,
  TripPlaceCategoryEntity
> {
  constructor(
    @Inject('ITripPlaceCategoryRepository')
    private readonly categories: ITripPlaceCategoryRepository,
  ) {}

  async execute(params: UpdatePlaceCategoryInput): Promise<TripPlaceCategoryEntity> {
    const input = validate(UpdatePlaceCategorySchema, params);
    const category = await loadWritableCategory(this.categories, input.accessibleOwners, input.id);

    if (input.icon !== undefined && input.iconCatalog && !input.iconCatalog.includes(input.icon)) {
      throw tripRefusal('ICON_NOT_FOUND', 'Icon not found');
    }

    const name = input.name?.replace(/\s+/g, ' ');
    const nameKey = name === undefined ? category.nameKey : placeNameKey(name);
    const archived = input.archived ?? category.archived;

    if (!archived && (nameKey !== category.nameKey || category.archived)) {
      const other = await this.categories.findByNameKey(category, nameKey);

      if (other && other.id !== category.id) {
        throw categoryNameInUse();
      }
    }

    return this.categories.update(category.id, {
      ...(input.archived === undefined ? {} : { archived: input.archived }),
      ...(input.color === undefined ? {} : { color: input.color }),
      ...(input.icon === undefined ? {} : { icon: input.icon }),
      ...(name === undefined ? {} : { name, nameKey }),
    });
  }
}
