import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { GetPopularTripCategoriesUseCase } from './index';

const tripRepository = { findPopularCategoryIds: jest.fn() };

describe('execute', () => {
  it('SHOULD return what the repository reads for the owner', async () => {
    tripRepository.findPopularCategoryIds.mockResolvedValue(['food']);

    const module = await Test.createTestingModule({
      providers: [
        GetPopularTripCategoriesUseCase,
        { provide: 'IFinanceTripRepository', useValue: tripRepository },
      ],
    }).compile();
    const params = { excludeTripId: 't1', limit: 8, owner: OwnerType.USER, ownerId: 'user-id' };

    await expect(module.get(GetPopularTripCategoriesUseCase).execute(params)).resolves.toEqual([
      'food',
    ]);
    expect(tripRepository.findPopularCategoryIds).toHaveBeenCalledWith(params);
  });
});
