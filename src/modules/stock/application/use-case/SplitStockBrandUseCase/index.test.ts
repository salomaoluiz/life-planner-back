import { brand, item } from '@stock/application/mocks/stock.mocks';

import { mocks, setup } from './index.mocks';

const base = {
  accessibleOwners: mocks.accessibleOwners,
  brandId: 'b1',
  itemId: 'item',
  userId: 'user-id',
};

it('SHOULD split the brand into a new item AND return both views', async () => {
  const result = await setup.execute({ ...base, name: 'Leite Italac' });

  expect(mocks.brands.split).toHaveBeenCalledWith({
    brandId: 'b1',
    itemId: 'item',
    name: 'Leite Italac',
  });
  expect(mocks.refresh.execute).toHaveBeenCalledWith({ id: 'new-item' });
  expect(result.created.item.id).toBe('new-item');
  expect(result.source.item.id).toBe('item');
});

it('SHOULD answer 422 LAST_BRAND WHEN the item has one active brand', async () => {
  mocks.stock.findById.mockResolvedValue(item([], (f) => f.withBrands([brand('b1')])));

  await expect(setup.execute(base)).rejects.toMatchObject({ response: { code: 'LAST_BRAND' } });
  expect(mocks.brands.split).not.toHaveBeenCalled();
});

it('SHOULD answer 404 for a brand of another item', async () => {
  await expect(setup.execute({ ...base, brandId: 'nope' })).rejects.toMatchObject({ status: 404 });
});
