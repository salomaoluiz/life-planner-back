import { BadRequestException, NotFoundException } from '@nestjs/common';

import { PackingQuantityMode } from '@travel/domain/enum';

import { archivedOwners, owners, packingItemFixture, packingSpies, setup } from './index.mocks';

const base = { accessibleOwners: owners, id: 'pack-1' };

describe('UpdatePackingItemUseCase', () => {
  beforeEach(() => {
    packingSpies.update.mockResolvedValue(packingItemFixture());
  });

  it('SHOULD update only the sent fields AND renew the keys of name and category', async () => {
    await setup.execute({
      ...base,
      category: ' Higiene ',
      name: ' Toothbrush ',
      notes: null,
      toBuy: true,
    });

    expect(packingSpies.update).toHaveBeenCalledWith('pack-1', {
      category: 'Higiene',
      categoryKey: 'higiene',
      name: 'Toothbrush',
      nameKey: 'toothbrush',
      notes: null,
      toBuy: true,
    });
  });
  it('SHOULD change the whose to a traveler of the trip or to shared', async () => {
    await setup.execute({ ...base, travelerId: 'tr-2' });
    await setup.execute({ ...base, travelerId: null });

    expect(packingSpies.update).toHaveBeenNthCalledWith(1, 'pack-1', { travelerId: 'tr-2' });
    expect(packingSpies.update).toHaveBeenNthCalledWith(2, 'pack-1', { travelerId: null });
    await expect(setup.execute({ ...base, travelerId: 'nope' })).rejects.toMatchObject({
      response: { code: 'PACKING_TRAVELER_INVALID' },
    });
  });
  it('SHOULD check the quantity against the item after the change', async () => {
    await setup.execute({
      ...base,
      quantity: 1,
      quantityMax: 7,
      quantityMode: PackingQuantityMode.PER_DAY,
    });
    expect(packingSpies.update).toHaveBeenCalledWith('pack-1', {
      quantity: 1,
      quantityMax: 7,
      quantityMode: 'PER_DAY',
    });

    packingSpies.findById.mockResolvedValue(
      packingItemFixture({
        quantity: 4,
        quantityMax: null,
        quantityMode: PackingQuantityMode.FIXED,
      }),
    );
    await setup.execute({ ...base, quantity: 6 });
    expect(packingSpies.update).toHaveBeenLastCalledWith('pack-1', {
      quantity: 6,
      quantityMax: null,
      quantityMode: 'FIXED',
    });
    await setup.execute({ ...base, quantityMode: PackingQuantityMode.NONE });
    expect(packingSpies.update).toHaveBeenLastCalledWith('pack-1', {
      quantity: null,
      quantityMax: null,
      quantityMode: 'NONE',
    });
    await expect(
      setup.execute({ ...base, quantity: 30, quantityMode: PackingQuantityMode.PER_DAY }),
    ).rejects.toBeDefined();
    await expect(
      setup.execute({ ...base, quantity: null, quantityMode: PackingQuantityMode.PER_DAY }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
  it('SHOULD answer 404 for an unknown item AND refuse a read only owner', async () => {
    await expect(
      setup.execute({ ...base, accessibleOwners: archivedOwners }),
    ).rejects.toBeDefined();

    packingSpies.findById.mockResolvedValue(null);
    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });
});
