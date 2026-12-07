import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { categorySpies, setup } from './index.mocks';

describe('DeletePlaceCategoriesByOwnerUseCase', () => {
  it('SHOULD purge the categories of the owner AND return how many went', async () => {
    categorySpies.deleteByOwner.mockResolvedValue(4);

    await expect(setup.execute({ owner: OwnerType.FAMILY, ownerId: 'fam-1' })).resolves.toBe(4);
    expect(categorySpies.deleteByOwner).toHaveBeenCalledWith({
      owner: OwnerType.FAMILY,
      ownerId: 'fam-1',
    });
  });
});
