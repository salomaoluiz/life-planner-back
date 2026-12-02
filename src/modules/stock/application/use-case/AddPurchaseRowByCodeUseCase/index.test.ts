import { BadRequestException } from '@nestjs/common';

import { item, purchaseRow } from '@stock/application/mocks/stock.mocks';
import { StockUnits } from '@stock/domain/entity/StockEntity';

import { base, mocks, rowId, setup } from './index.mocks';

it('SHOULD add the owner’s item WITH the brand that owns the code, WITHOUT asking Open Food Facts', async () => {
  mocks.stock.findByBarcode.mockResolvedValue([
    { brandId: 'brand-1', item: item([], (f) => f.withId('item-1')) },
  ]);

  const result = await setup.execute(base);

  expect(result.source).toBe('ITEM');
  expect(mocks.stock.findByBarcode).toHaveBeenCalledWith(
    [expect.objectContaining({ ownerId: 'user-id' })],
    '7891000100103',
  );
  expect(mocks.purchases.upsertRow).toHaveBeenCalledWith(
    expect.objectContaining({ brandId: 'brand-1', itemId: 'item-1', quantity: 1, rowId }),
  );
  expect(mocks.off.getProduct).not.toHaveBeenCalled();
});

it('SHOULD create a named outside-the-list row from Open Food Facts WITH the code', async () => {
  mocks.off.getProduct.mockResolvedValue({ brands: 'Marca', name: 'Café', quantity: '500 g' });

  const result = await setup.execute(base);

  expect(result.source).toBe('OPEN_FOOD_FACTS');
  expect(mocks.purchases.upsertRow).toHaveBeenCalledWith(
    expect.objectContaining({
      barcode: '7891000100103',
      description: 'Café',
      quantity: undefined,
      unit: StockUnits.KILOGRAM,
    }),
  );
});

it('SHOULD list up to 3 similar items of the same unit for an unknown code (spec 133 FR 22)', async () => {
  mocks.off.getProduct.mockResolvedValue({
    brands: 'Elegê',
    name: 'Leite UHT 1 L',
    quantity: '1 L',
  });
  mocks.similar.execute.mockResolvedValue([
    { description: 'Leite', id: 'i1', unit: StockUnits.LITER },
    { description: 'Leite de coco', id: 'i2', unit: StockUnits.UNIT },
  ]);

  const result = await setup.execute(base);

  expect(result.similarItems).toEqual([{ description: 'Leite', id: 'i1', unit: StockUnits.LITER }]);
});

it('SHOULD create a placeholder row WHEN nobody knows the code', async () => {
  const result = await setup.execute(base);

  expect(result.source).toBe('NONE');
  expect(mocks.purchases.upsertRow).toHaveBeenCalledWith(
    expect.objectContaining({
      barcode: '7891000100103',
      description: 'Produto 7891000100103',
      quantity: 1,
      unit: StockUnits.UNIT,
    }),
  );
});

it('SHOULD generate the row id WHEN the client sends none', async () => {
  await setup.execute({ ...base, rowId: undefined });

  expect(mocks.purchases.upsertRow.mock.calls[0][0].rowId).toMatch(/^[0-9a-f-]{36}$/);
});

it('SHOULD answer 400 for a wrong check digit WITHOUT writing', async () => {
  await expect(setup.execute({ ...base, code: '7891000100104' })).rejects.toThrow(
    BadRequestException,
  );
  expect(mocks.purchases.upsertRow).not.toHaveBeenCalled();
});

describe('re-scan (spec 136)', () => {
  function twin(extra = {}) {
    return purchaseRow('twin-id', {
      barcode: '7891000100103',
      description: 'Leite integral 1 L',
      ...extra,
    });
  }

  it('SHOULD skip Open Food Facts AND report rescanned WHEN a row without item has the code', async () => {
    mocks.purchases.findRows.mockResolvedValue([twin({ quantity: 1, unit: StockUnits.UNIT })]);
    mocks.purchases.upsertRow.mockResolvedValue({
      convertedToOutside: false,
      merged: true,
      row: twin({ quantity: 2 }),
    });

    const result = await setup.execute(base);

    expect(mocks.off.getProduct).not.toHaveBeenCalled();
    expect(mocks.purchases.upsertRow).toHaveBeenCalledWith(
      expect.objectContaining({ barcode: '7891000100103', quantity: 1 }),
    );
    expect(result).toMatchObject({ rescanned: true, source: 'OPEN_FOOD_FACTS' });
    expect(result.similarItems).toBeUndefined();
  });

  it('SHOULD answer source NONE WHEN the twin still has the placeholder name', async () => {
    mocks.purchases.findRows.mockResolvedValue([
      twin({ description: 'Produto 7891000100103', unit: StockUnits.UNIT }),
    ]);
    mocks.purchases.upsertRow.mockResolvedValue({
      convertedToOutside: false,
      merged: true,
      row: twin({ description: 'Produto 7891000100103' }),
    });

    expect((await setup.execute(base)).source).toBe('NONE');
  });

  it('SHOULD ignore a twin in NOT_FOUND AND call Open Food Facts', async () => {
    mocks.purchases.findRows.mockResolvedValue([twin({ state: 'NOT_FOUND' })]);

    const result = await setup.execute(base);

    expect(mocks.off.getProduct).toHaveBeenCalled();
    expect(result.rescanned).toBe(false);
  });

  it('SHOULD send no quantity WHEN the twin unit is not unit (kg/L stay empty)', async () => {
    mocks.purchases.findRows.mockResolvedValue([twin({ unit: StockUnits.KILOGRAM })]);
    mocks.purchases.upsertRow.mockResolvedValue({
      convertedToOutside: false,
      merged: true,
      row: twin(),
    });

    await setup.execute(base);

    expect(mocks.purchases.upsertRow.mock.calls[0][0].quantity).toBeUndefined();
  });

  it('SHOULD report rescanned from the repository for an item holder', async () => {
    mocks.stock.findByBarcode.mockResolvedValue([
      { brandId: 'brand-1', item: item([], (f) => f.withId('item-1')) },
    ]);
    mocks.purchases.upsertRow.mockResolvedValue({
      convertedToOutside: false,
      merged: true,
      row: twin({ itemId: 'item-1' }),
    });

    expect((await setup.execute(base)).rescanned).toBe(true);
  });
});
