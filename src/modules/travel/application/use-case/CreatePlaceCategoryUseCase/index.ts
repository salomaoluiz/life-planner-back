import { ForbiddenException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { CreatePlaceCategoryInput, CreatePlaceCategorySchema } from '@travel/application/dto/Place';
import { categoryNameInUse } from '@travel/application/service/PlaceWrite';
import { ensureOwnerWritable, tripRefusal } from '@travel/application/service/TripAccess';
import { hasOwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripPlaceCategoryEntity } from '@travel/domain/entity/TripPlaceCategoryEntity';
import { MAX_PLACE_CATEGORIES } from '@travel/domain/enum';
import { ITripPlaceCategoryRepository } from '@travel/domain/repository';
import { placeNameKey } from '@travel/domain/service/PlaceNameKey';

// Spec 149 FR 9: unique name per owner among the active ones (409), 100 per owner (422), an icon of the catalog.
export class CreatePlaceCategoryUseCase implements UseCaseWithParams<
  CreatePlaceCategoryInput,
  TripPlaceCategoryEntity
> {
  constructor(
    @Inject('ITripPlaceCategoryRepository')
    private readonly categories: ITripPlaceCategoryRepository,
  ) {}

  async execute(params: CreatePlaceCategoryInput): Promise<TripPlaceCategoryEntity> {
    const input = validate(CreatePlaceCategorySchema, params);
    const owner = { owner: input.ownerType, ownerId: input.ownerId };

    if (!hasOwnerAccess(input.accessibleOwners, owner)) {
      throw new ForbiddenException('You cannot write to this owner');
    }

    ensureOwnerWritable(input.accessibleOwners, owner);

    if (input.iconCatalog && !input.iconCatalog.includes(input.icon)) {
      throw tripRefusal('ICON_NOT_FOUND', 'Icon not found');
    }

    const nameKey = placeNameKey(input.name);

    if (await this.categories.findByNameKey(owner, nameKey)) {
      throw categoryNameInUse();
    }
    if ((await this.categories.countByOwner(owner)) >= MAX_PLACE_CATEGORIES) {
      throw tripRefusal('PLACE_CATEGORIES_LIMIT', 'The limit of place categories was reached');
    }

    return this.categories.create({
      color: input.color,
      icon: input.icon,
      name: input.name.replace(/\s+/g, ' '),
      nameKey,
      ...owner,
      suggestionKey: null,
    });
  }
}
