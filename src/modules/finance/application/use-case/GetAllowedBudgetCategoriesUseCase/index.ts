import { Inject } from '@nestjs/common';

import { AccountStatus, TransactionType } from '@finance/domain/enum';
import { IFinanceCategoryRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface AllowedBudgetCategories {
  allowed: string[];
  refused: { categoryId: string; reason: BudgetCategoryReason }[];
}
export type BudgetCategoryReason = 'ARCHIVED' | 'NOT_EXPENSE' | 'NOT_READABLE' | 'SYSTEM';
export interface GetAllowedBudgetCategoriesInput {
  categoryIds: string[];
  owner: OwnerType;
  ownerId: string;
}

// Spec 146 FR 3 and section 4: an expense, non-system category the TRIP OWNER reads (personal trip: the user's own and ALL
// scope; family trip: the family's and ALL scopes that include it). An archived one is reported as `ARCHIVED` so the
// caller can keep a line that already exists and refuse a new one.
export class GetAllowedBudgetCategoriesUseCase implements UseCaseWithParams<
  GetAllowedBudgetCategoriesInput,
  AllowedBudgetCategories
> {
  constructor(
    @Inject('IFinanceCategoryRepository')
    private readonly categoryRepository: IFinanceCategoryRepository,
  ) {}

  async execute(params: GetAllowedBudgetCategoriesInput): Promise<AllowedBudgetCategories> {
    const ids = [...new Set(params.categoryIds)];

    if (ids.length === 0) {
      return { allowed: [], refused: [] };
    }

    const readable = new Map(
      (
        await this.categoryRepository.findCategories({
          owners: [{ owner: params.owner, ownerId: params.ownerId }],
        })
      ).map((category) => [category.id, category]),
    );
    const unread = ids.filter((id) => !readable.has(id));
    const system = new Set(await this.categoryRepository.findSystemCategoryIds(unread));
    const result: AllowedBudgetCategories = { allowed: [], refused: [] };

    for (const id of ids) {
      const category = readable.get(id);

      if (!category) {
        result.refused.push({ categoryId: id, reason: system.has(id) ? 'SYSTEM' : 'NOT_READABLE' });
      } else if (category.type !== TransactionType.EXPENSE) {
        result.refused.push({ categoryId: id, reason: 'NOT_EXPENSE' });
      } else if (category.status === AccountStatus.ARCHIVED) {
        result.refused.push({ categoryId: id, reason: 'ARCHIVED' });
      } else {
        result.allowed.push(id);
      }
    }

    return result;
  }
}
