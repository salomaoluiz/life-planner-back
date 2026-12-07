import { ForbiddenException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { ListPlaceCategoriesInput, ListPlaceCategoriesSchema } from '@travel/application/dto/Place';
import { hasOwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripPlaceCategoryWithCount } from '@travel/domain/entity/TripPlaceCategoryEntity';
import { ITripPlaceCategoryRepository } from '@travel/domain/repository';
import {
  PLACE_CATEGORY_PRESETS,
  PlaceCategoryPreset,
} from '@travel/domain/service/PlaceCategoryPresets';
import { placeNameKey } from '@travel/domain/service/PlaceNameKey';

export interface PlaceCategoriesResult {
  items: TripPlaceCategoryWithCount[];
  readOnly: boolean;
  suggestions: { color: string; icon: string; key: string; name: string }[];
}

function isMaterialized(
  preset: PlaceCategoryPreset,
  items: TripPlaceCategoryWithCount[],
  name: string,
): boolean {
  return items.some(
    (item) =>
      item.suggestionKey === preset.key || (!item.archived && item.nameKey === placeNameKey(name)),
  );
}

// Spec 149 FR 11, 12: the categories of one owner with the places that use each, plus the suggested ones that were not
// used yet (a preset is used when the owner has its key, archived or not, or an active category with the same name).
export class ListPlaceCategoriesUseCase implements UseCaseWithParams<
  ListPlaceCategoriesInput,
  PlaceCategoriesResult
> {
  constructor(
    @Inject('ITripPlaceCategoryRepository')
    private readonly categories: ITripPlaceCategoryRepository,
  ) {}

  async execute(params: ListPlaceCategoriesInput): Promise<PlaceCategoriesResult> {
    const input = validate(ListPlaceCategoriesSchema, params);
    const owner = { owner: input.ownerType, ownerId: input.ownerId };

    if (!hasOwnerAccess(input.accessibleOwners, owner)) {
      throw new ForbiddenException('You cannot read this owner');
    }

    const items = await this.categories.listWithCounts([owner]);

    return {
      items,
      readOnly: input.accessibleOwners.some(
        (access) =>
          access.owner === owner.owner && access.ownerId === owner.ownerId && access.archived,
      ),
      suggestions: PLACE_CATEGORY_PRESETS.flatMap((preset) => {
        const name = preset.names[input.language];

        return isMaterialized(preset, items, name)
          ? []
          : [{ color: preset.color, icon: preset.icon, key: preset.key, name }];
      }),
    };
  }
}
