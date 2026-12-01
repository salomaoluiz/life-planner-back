import { NotFoundException } from '@nestjs/common';

import { archivedOwners, item } from '@stock/application/mocks/stock.mocks';

import { mocks, setup } from './index.mocks';

const base = { accessibleOwners: mocks.accessibleOwners, itemId: 'item', userId: 'user-id' };

it('SHOULD create the brand with the normalized code AND return the item view', async () => {
  const view = await setup.execute({
    ...base,
    barcode: '036000291452',
    description: 'Integral 1 L',
    estimatedUnitPriceCents: 429,
    name: 'Piracanjuba',
  });

  expect(mocks.brands.create).toHaveBeenCalledWith('item', {
    barcode: '0036000291452',
    description: 'Integral 1 L',
    estimatedUnitPriceCents: 429,
    name: 'Piracanjuba',
  });
  expect(view.item.id).toBe('item');
});

it('SHOULD answer 422 BRAND_DUPLICATE WHEN name and description already exist', async () => {
  await expect(setup.execute({ ...base, name: 'italac' })).rejects.toMatchObject({
    response: { code: 'BRAND_DUPLICATE' },
  });
  expect(mocks.brands.create).not.toHaveBeenCalled();
});

it('SHOULD answer 409 BARCODE_IN_USE with item and brand WHEN another brand has the code', async () => {
  mocks.stock.findByBarcode.mockResolvedValue([
    { brandId: 'x', item: item([], (f) => f.withId('other')) },
  ]);

  await expect(
    setup.execute({ ...base, barcode: '7891000100103', name: 'Nova' }),
  ).rejects.toMatchObject({ response: { code: 'BARCODE_IN_USE', itemId: 'other' } });
});

it('SHOULD answer 404 for an item of someone else AND 422 for an archived family', async () => {
  mocks.stock.findById.mockResolvedValueOnce(item([], (f) => f.withOwnerId('stranger')));
  await expect(setup.execute({ ...base, name: 'X' })).rejects.toThrow(NotFoundException);

  mocks.stock.findById.mockResolvedValue(
    item([], (f) => f.withOwner('FAMILY' as never).withOwnerId('family-id')),
  );
  await expect(
    setup.execute({ ...base, accessibleOwners: archivedOwners, name: 'X' }),
  ).rejects.toMatchObject({ status: 422 });
});
