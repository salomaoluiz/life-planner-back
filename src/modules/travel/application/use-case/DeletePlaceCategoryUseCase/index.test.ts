import { ConflictException, NotFoundException } from '@nestjs/common';

import { categoryFixture, categorySpies, owners, setup } from './index.mocks';

const base = { accessibleOwners: owners, id: 'cat-1' };

describe('DeletePlaceCategoryUseCase', () => {
  beforeEach(() => {
    categorySpies.findById.mockResolvedValue(categoryFixture());
  });

  it('SHOULD delete a category no place uses', async () => {
    categorySpies.listWithCounts.mockResolvedValue([{ ...categoryFixture(), placeCount: 0 }]);

    await setup.execute(base);

    expect(categorySpies.deleteById).toHaveBeenCalledWith('cat-1');
  });

  it('SHOULD refuse a category 3 places use (409 with the count)', async () => {
    categorySpies.listWithCounts.mockResolvedValue([{ ...categoryFixture(), placeCount: 3 }]);

    const error = await setup.execute(base).catch((caught) => caught);

    expect(error).toBeInstanceOf(ConflictException);
    expect(error.getResponse()).toMatchObject({ code: 'PLACE_CATEGORY_IN_USE', placeCount: 3 });
    expect(categorySpies.deleteById).not.toHaveBeenCalled();
  });

  it('SHOULD answer 404 for a category that is not readable', async () => {
    categorySpies.findById.mockResolvedValue(null);

    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });
});
