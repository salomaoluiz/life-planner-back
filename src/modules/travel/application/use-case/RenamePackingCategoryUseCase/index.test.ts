import { NotFoundException } from '@nestjs/common';

import { archivedOwners, owners, packingSpies, setup } from './index.mocks';

const base = {
  accessibleOwners: owners,
  from: ' Roupas ',
  to: 'Roupas  de frio',
  tripId: 'trip-1',
};

describe('RenamePackingCategoryUseCase', () => {
  it('SHOULD rename by key in one statement AND return how many moved', async () => {
    packingSpies.renameCategory.mockResolvedValue({ ids: ['a', 'b'] });

    await expect(setup.execute(base)).resolves.toEqual({ ids: ['a', 'b'], updated: 2 });
    expect(packingSpies.renameCategory).toHaveBeenCalledWith('trip-1', 'roupas', {
      category: 'Roupas de frio',
      categoryKey: 'roupas de frio',
    });
  });
  it('SHOULD answer 404 when the category does not exist', async () => {
    packingSpies.renameCategory.mockResolvedValue({ ids: [] });

    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });
  it('SHOULD refuse a read only owner', async () => {
    await expect(
      setup.execute({ ...base, accessibleOwners: archivedOwners }),
    ).rejects.toBeDefined();
  });
});
