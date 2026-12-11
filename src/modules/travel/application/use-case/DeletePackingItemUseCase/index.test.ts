import { NotFoundException } from '@nestjs/common';

import { archivedOwners, owners, packingSpies, setup } from './index.mocks';

const base = { accessibleOwners: owners, id: 'pack-1', userId: 'user-1' };

describe('DeletePackingItemUseCase', () => {
  it('SHOULD delete the item', async () => {
    await setup.execute(base);

    expect(packingSpies.deleteById).toHaveBeenCalledWith('pack-1');
  });
  it('SHOULD answer 404 for an unknown item AND refuse a read only owner', async () => {
    await expect(
      setup.execute({ ...base, accessibleOwners: archivedOwners }),
    ).rejects.toBeDefined();
    expect(packingSpies.deleteById).not.toHaveBeenCalled();

    packingSpies.findById.mockResolvedValue(null);
    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });
});
