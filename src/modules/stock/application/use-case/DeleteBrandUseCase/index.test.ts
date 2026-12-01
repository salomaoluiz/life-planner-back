import { NotFoundException } from '@nestjs/common';

import { brand, item } from '@stock/application/mocks/stock.mocks';

import { mocks, setup } from './index.mocks';

const base = {
  accessibleOwners: mocks.accessibleOwners,
  brandId: 'b1',
  itemId: 'item',
  userId: 'user-id',
};

it('SHOULD delete a brand that never had a lot AND return the item', async () => {
  const view = await setup.execute(base);

  expect(mocks.brands.delete).toHaveBeenCalledWith('b1');
  expect(view.item.id).toBe('item');
});

it('SHOULD answer 409 with the lot count WHEN the brand has lots (archive instead)', async () => {
  mocks.brands.countLots.mockResolvedValue(3);

  await expect(setup.execute(base)).rejects.toMatchObject({
    response: { code: 'BRAND_HAS_LOTS', lotCount: 3 },
  });
  expect(mocks.brands.delete).not.toHaveBeenCalled();
});

it('SHOULD answer 422 LAST_BRAND for the only active brand', async () => {
  mocks.stock.findById.mockResolvedValue(item([], (f) => f.withBrands([brand('b1')])));

  await expect(setup.execute(base)).rejects.toMatchObject({ response: { code: 'LAST_BRAND' } });
});

it('SHOULD answer 404 for an unknown brand', async () => {
  await expect(setup.execute({ ...base, brandId: 'nope' })).rejects.toThrow(NotFoundException);
});
