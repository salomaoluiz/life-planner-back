import { Inject } from '@nestjs/common';

import { IFinanceCategoryRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface GetCategoryAncestorsInput {
  categoryIds: string[];
}

// Walks a category tree up (a few levels): the categories are read by id, never filtered by reader (spec 146 section 7),
// so the answer is ids only.
const MAX_LEVELS = 8;

// Spec 146 FR 8: the parent of every category in `categoryIds` and of its ancestors (`null` for a root).
export class GetCategoryAncestorsUseCase implements UseCaseWithParams<
  GetCategoryAncestorsInput,
  Map<string, null | string>
> {
  constructor(
    @Inject('IFinanceCategoryRepository')
    private readonly categoryRepository: IFinanceCategoryRepository,
  ) {}

  async execute(params: GetCategoryAncestorsInput): Promise<Map<string, null | string>> {
    const parents = new Map<string, null | string>();
    let pending = [...new Set(params.categoryIds)];

    for (let level = 0; level < MAX_LEVELS && pending.length > 0; level += 1) {
      const found = await this.categoryRepository.findCategoriesByIds(pending);

      for (const category of found) {
        parents.set(category.id, category.parentId ?? null);
      }

      pending = [
        ...new Set(
          found.flatMap((category) =>
            category.parentId && !parents.has(category.parentId) ? [category.parentId] : [],
          ),
        ),
      ];
    }

    return parents;
  }
}
