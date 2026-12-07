import { NotFoundException } from '@nestjs/common';

import { ensureOwnerWritable } from '@travel/application/service/TripAccess';
import { hasOwnerAccess, OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripPlaceCategoryEntity } from '@travel/domain/entity/TripPlaceCategoryEntity';
import { ITripPlaceCategoryRepository } from '@travel/domain/repository';

// Spec 149 section 4: the owner of the category decides (404 for one the caller cannot read, 422 on an archived family).
export async function loadWritableCategory(
  categories: ITripPlaceCategoryRepository,
  accessibleOwners: OwnerAccess[],
  id: string,
): Promise<TripPlaceCategoryEntity> {
  const category = await categories.findById(id);

  if (!category || !hasOwnerAccess(accessibleOwners, category)) {
    throw new NotFoundException();
  }

  ensureOwnerWritable(accessibleOwners, category);

  return category;
}
