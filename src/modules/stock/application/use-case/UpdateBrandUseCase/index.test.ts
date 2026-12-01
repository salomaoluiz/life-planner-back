import { NotFoundException } from '@nestjs/common';

import { brand, item } from '@stock/application/mocks/stock.mocks';

import { mocks, setup } from './index.mocks';

const base = {
  accessibleOwners: mocks.accessibleOwners,
  brandId: 'b1',
  itemId: 'item',
  userId: 'user-id',
};

it('SHOULD update the fields, normalize new codes AND clear an empty description', async () => {
  await setup.execute({
    ...base,
    addBarcodes: ['036000291452'],
    description: '',
    estimatedUnitPriceCents: 450,
    name: 'Italac Premium',
    removeBarcodes: ['123'],
  });

  expect(mocks.brands.update).toHaveBeenCalledWith('b1', {
    addBarcodes: ['0036000291452'],
    archived: undefined,
    description: null,
    estimatedUnitPriceCents: 450,
    name: 'Italac Premium',
    notes: undefined,
    removeBarcodes: ['123'],
  });
});

it('SHOULD archive a brand WHEN another active brand remains', async () => {
  await setup.execute({ ...base, archived: true });

  expect(mocks.brands.update).toHaveBeenCalledWith(
    'b1',
    expect.objectContaining({ archived: true }),
  );
});

it('SHOULD answer 422 LAST_BRAND WHEN archiving the last active brand', async () => {
  mocks.stock.findById.mockResolvedValue(item([], (f) => f.withBrands([brand('b1')])));

  await expect(setup.execute({ ...base, archived: true })).rejects.toMatchObject({
    response: { code: 'LAST_BRAND' },
  });
  expect(mocks.brands.update).not.toHaveBeenCalled();
});

it('SHOULD answer 422 BRAND_DUPLICATE WHEN the new name collides with another brand', async () => {
  await expect(
    setup.execute({ ...base, description: 'Integral', name: 'Piracanjuba' }),
  ).rejects.toMatchObject({ response: { code: 'BRAND_DUPLICATE' } });
});

it('SHOULD answer 409 BARCODE_IN_USE WHEN the code belongs to another brand', async () => {
  mocks.stock.findByBarcode.mockResolvedValue([
    { brandId: 'other', item: item([], (f) => f.withId('other')) },
  ]);

  await expect(setup.execute({ ...base, addBarcodes: ['7891000100103'] })).rejects.toMatchObject({
    response: { code: 'BARCODE_IN_USE' },
  });
});

it('SHOULD answer 404 for a brand that is not of the item AND 400-level for an empty body', async () => {
  await expect(setup.execute({ ...base, brandId: 'nope', name: 'X' })).rejects.toThrow(
    NotFoundException,
  );
  await expect(setup.execute(base)).rejects.toThrow();
});
