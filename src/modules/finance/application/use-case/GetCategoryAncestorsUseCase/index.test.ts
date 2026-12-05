import { Test } from '@nestjs/testing';

import { GetCategoryAncestorsUseCase } from './index';

const categoryRepository = { findCategoriesByIds: jest.fn() };

let setup: GetCategoryAncestorsUseCase;

beforeEach(async () => {
  jest.clearAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      GetCategoryAncestorsUseCase,
      { provide: 'IFinanceCategoryRepository', useValue: categoryRepository },
    ],
  }).compile();

  setup = module.get(GetCategoryAncestorsUseCase);
});

describe('execute', () => {
  it('SHOULD walk up level by level AND return null for a root', async () => {
    categoryRepository.findCategoriesByIds
      .mockResolvedValueOnce([{ id: 'bus', parentId: 'transport' }])
      .mockResolvedValueOnce([{ id: 'transport', parentId: undefined }]);

    const result = await setup.execute({ categoryIds: ['bus', 'bus'] });

    expect(result).toEqual(
      new Map([
        ['bus', 'transport'],
        ['transport', null],
      ]),
    );
    expect(categoryRepository.findCategoriesByIds).toHaveBeenNthCalledWith(1, ['bus']);
    expect(categoryRepository.findCategoriesByIds).toHaveBeenNthCalledWith(2, ['transport']);
  });

  it('SHOULD read nothing for no ids', async () => {
    expect(await setup.execute({ categoryIds: [] })).toEqual(new Map());
    expect(categoryRepository.findCategoriesByIds).not.toHaveBeenCalled();
  });

  it('SHOULD stop on a corrupted cycle', async () => {
    categoryRepository.findCategoriesByIds.mockImplementation(async (ids: string[]) =>
      ids.map((id) => ({ id, parentId: id === 'a' ? 'b' : 'a' })),
    );

    const result = await setup.execute({ categoryIds: ['a'] });

    expect(result.size).toBe(2);
  });
});
