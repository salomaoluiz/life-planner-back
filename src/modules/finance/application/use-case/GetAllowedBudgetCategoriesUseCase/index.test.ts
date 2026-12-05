import { Test } from '@nestjs/testing';

import { AccountStatus, TransactionType } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { GetAllowedBudgetCategoriesUseCase } from './index';

const categoryRepository = { findCategories: jest.fn(), findSystemCategoryIds: jest.fn() };
const owner = { categoryIds: [] as string[], owner: OwnerType.FAMILY, ownerId: 'family-id' };

function category(id: string, overrides: Record<string, unknown> = {}) {
  return { id, status: AccountStatus.ACTIVE, type: TransactionType.EXPENSE, ...overrides };
}

let setup: GetAllowedBudgetCategoriesUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  categoryRepository.findSystemCategoryIds.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      GetAllowedBudgetCategoriesUseCase,
      { provide: 'IFinanceCategoryRepository', useValue: categoryRepository },
    ],
  }).compile();

  setup = module.get(GetAllowedBudgetCategoriesUseCase);
});

describe('execute', () => {
  it('SHOULD allow active expense categories the owner reads', async () => {
    categoryRepository.findCategories.mockResolvedValue([category('food')]);

    const result = await setup.execute({ ...owner, categoryIds: ['food'] });

    expect(result).toEqual({ allowed: ['food'], refused: [] });
    expect(categoryRepository.findCategories).toHaveBeenCalledWith({
      owners: [{ owner: OwnerType.FAMILY, ownerId: 'family-id' }],
    });
  });

  it('SHOULD refuse income, archived, system and unreadable categories with the reason', async () => {
    categoryRepository.findCategories.mockResolvedValue([
      category('salary', { type: TransactionType.INCOME }),
      category('old', { status: AccountStatus.ARCHIVED }),
    ]);
    categoryRepository.findSystemCategoryIds.mockResolvedValue(['fee']);

    const result = await setup.execute({
      ...owner,
      categoryIds: ['salary', 'old', 'fee', 'personal'],
    });

    expect(result.refused).toEqual([
      { categoryId: 'salary', reason: 'NOT_EXPENSE' },
      { categoryId: 'old', reason: 'ARCHIVED' },
      { categoryId: 'fee', reason: 'SYSTEM' },
      { categoryId: 'personal', reason: 'NOT_READABLE' },
    ]);
  });

  it('SHOULD read nothing for no ids', async () => {
    expect(await setup.execute(owner)).toEqual({ allowed: [], refused: [] });
    expect(categoryRepository.findCategories).not.toHaveBeenCalled();
  });
});
