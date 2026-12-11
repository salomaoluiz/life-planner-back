import { NotFoundException } from '@nestjs/common';

import { archivedOwners, owners, packingItemFixture, packingSpies, setup } from './index.mocks';

const base = { accessibleOwners: owners, id: 'pack-1', userId: 'user-9' };

describe('SetPackingItemPackedUseCase', () => {
  it('SHOULD tick the item for the requesting user', async () => {
    packingSpies.setPacked.mockResolvedValue(
      packingItemFixture({ packedAt: new Date(), packedBy: 'user-9' }),
    );

    await expect(setup.execute(base)).resolves.toMatchObject({ item: { packedBy: 'user-9' } });
    expect(packingSpies.setPacked).toHaveBeenCalledWith('pack-1', 'user-9');
  });
  it('SHOULD refuse a read only owner AND answer 404 for an unknown item', async () => {
    await expect(
      setup.execute({ ...base, accessibleOwners: archivedOwners }),
    ).rejects.toBeDefined();

    packingSpies.findById.mockResolvedValue(null);
    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });
});
