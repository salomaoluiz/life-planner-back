import { ConflictException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { PlaceIdInput, PlaceIdSchema } from '@travel/application/dto/Place';
import { loadWritableCategory } from '@travel/application/service/PlaceCategoryAccess';
import { ITripPlaceCategoryRepository } from '@travel/domain/repository';

// Spec 149 FR 12: a category that a place uses is archived, never deleted (409 with the count).
export class DeletePlaceCategoryUseCase implements UseCaseWithParams<PlaceIdInput, void> {
  constructor(
    @Inject('ITripPlaceCategoryRepository')
    private readonly categories: ITripPlaceCategoryRepository,
  ) {}

  async execute(params: PlaceIdInput): Promise<void> {
    const input = validate(PlaceIdSchema, params);
    const category = await loadWritableCategory(this.categories, input.accessibleOwners, input.id);
    const used = (await this.categories.listWithCounts([category])).find(
      (item) => item.id === category.id,
    );

    if (used && used.placeCount > 0) {
      throw new ConflictException({
        code: 'PLACE_CATEGORY_IN_USE',
        message: 'A place uses this category',
        placeCount: used.placeCount,
        statusCode: 409,
      });
    }

    await this.categories.deleteById(category.id);
  }
}
