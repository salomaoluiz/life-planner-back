import { NotFoundException } from '@nestjs/common';

import { archivedOwners, owners, packingItemFixture, packingSpies, setup } from './index.mocks';

const base = { accessibleOwners: owners, id: 'pack-1', userId: 'user-9' };

describe('ClearPackingItemPackedUseCase', () => {
  it('SHOULD untick the item', async () => {
    packingSpies.setPacked.mockResolvedValue(packingItemFixture());

    await expect(setup.execute(base)).resolves.toMatchObject({ item: { packedAt: null } });
    expect(packingSpies.setPacked).toHaveBeenCalledWith('pack-1', null);
  });
  it('SHOULD refuse a read only owner AND answer 404 for an unknown item', async () => {
    await expect(
      setup.execute({ ...base, accessibleOwners: archivedOwners }),
    ).rejects.toBeDefined();

    packingSpies.findById.mockResolvedValue(null);
    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });
});
