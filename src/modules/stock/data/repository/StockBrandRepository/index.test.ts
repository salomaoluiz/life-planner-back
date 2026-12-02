import { Prisma } from '@db/client';

import { mocks, setup } from './index.mocks';

const { models, raws } = mocks;
const at = new Date('2026-11-18T00:00:00.000Z');
const target = { description: 'Leite', id: 't', owner: 'USER', owner_id: 'u', unit: 'liter' };

describe('create / update / delete / countLots', () => {
  it('SHOULD create a brand in the owner of its item', async () => {
    models.stockItem.findUniqueOrThrow.mockResolvedValue({ id: 'i', owner: 'USER', owner_id: 'u' });
    models.stockBrandBarcode.findFirst.mockResolvedValue(null);
    models.stockItemBrand.create.mockResolvedValue({ id: 'b' });

    await setup.create('i', { barcode: '789', name: 'Italac' });

    expect(models.stockItemBrand.create.mock.calls[0][0].data).toMatchObject({
      barcodes: { create: { code: '789', owner: 'USER', owner_id: 'u' } },
      item_id: 'i',
      name: 'Italac',
    });
  });

  it('SHOULD count the lots AND delete by id', async () => {
    models.stockLot.count.mockResolvedValue(2);

    expect(await setup.countLots('b')).toBe(2);
    await setup.delete('b');
    expect(models.stockItemBrand.deleteMany).toHaveBeenCalledWith({ where: { id: 'b' } });
  });

  it('SHOULD update fields, archive, remove and add barcodes in one transaction', async () => {
    models.stockItemBrand.findUniqueOrThrow.mockResolvedValue({
      id: 'b',
      item: { id: 'i', owner: 'USER', owner_id: 'u' },
    });
    models.stockBrandBarcode.findFirst.mockResolvedValue(null);

    await setup.update('b', {
      addBarcodes: ['789'],
      archived: true,
      name: 'Nova',
      removeBarcodes: ['123'],
    });

    expect(models.stockItemBrand.update.mock.calls[0][0].data).toMatchObject({
      archived_at: expect.any(Date),
      name: 'Nova',
    });
    expect(models.stockBrandBarcode.deleteMany).toHaveBeenCalledWith({
      where: { brand_id: 'b', code: { in: ['123'] } },
    });
    expect(models.stockBrandBarcode.upsert.mock.calls[0][0].create).toMatchObject({
      brand_id: 'b',
      code: '789',
    });
  });

  it('SHOULD reactivate (archived false) AND answer 409 BRAND_DUPLICATE on a unique violation', async () => {
    models.stockItemBrand.findUniqueOrThrow.mockResolvedValue({
      id: 'b',
      item: { id: 'i', owner: 'USER', owner_id: 'u' },
    });
    await setup.update('b', { archived: false });
    expect(models.stockItemBrand.update.mock.calls[0][0].data.archived_at).toBeNull();

    models.stockItemBrand.update.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('dup', { clientVersion: 'x', code: 'P2002' }),
    );
    await expect(setup.update('b', { name: 'Dup' })).rejects.toMatchObject({
      response: { code: 'BRAND_DUPLICATE' },
    });

    models.stockItemBrand.update.mockRejectedValueOnce(new Error('boom'));
    await expect(setup.update('b', { name: 'X' })).rejects.toThrow('boom');
  });
});

describe('prices', () => {
  it('SHOULD map the price points of the brands AND skip the read for no items', async () => {
    models.stockPriceHistory.findMany.mockResolvedValue([
      {
        brand_id: 'b',
        date: at,
        item_id: 'i',
        market: { name: 'A' },
        market_id: 'm',
        unit: 'unit',
        unit_price_cents: 429,
      },
      {
        brand_id: 'b',
        date: at,
        item_id: 'i',
        market: { name: 'A' },
        market_id: 'm',
        unit: 'kilogram',
        unit_price_cents: 9999,
      },
    ]);
    models.stockItem.findMany.mockResolvedValue([{ id: 'i', unit: 'unit' }]);

    expect(await setup.findPricePoints(['i'], at)).toEqual([
      { brandId: 'b', date: at, marketId: 'm', marketName: 'A', unitPriceCents: 429 },
    ]);
    expect(await setup.findPricePoints([], at)).toEqual([]);
  });

  it('SHOULD answer the last purchase date of each brand', async () => {
    models.stockPriceHistory.groupBy.mockResolvedValue([
      { _max: { date: at }, brand_id: 'b1' },
      { _max: { date: null }, brand_id: 'b2' },
    ]);

    expect(await setup.findLastPurchaseDates('i')).toEqual(new Map([['b1', at]]));
  });
});

describe('group assistant', () => {
  it('SHOULD read the candidates and the similar pairs, one statement each', async () => {
    raws.$queryRaw
      .mockResolvedValueOnce([
        { description: 'Leite', id: '1', ideal: 4, min: 2, quantity: 3, unit: 'liter' },
        { description: 'Leite B', id: '2', ideal: null, min: null, quantity: 0, unit: 'liter' },
      ])
      .mockResolvedValueOnce([{ a: '1', b: '2' }]);

    const result = await setup.findGroupCandidates({ owner: 'USER', ownerId: 'u' } as never);

    expect(raws.$queryRaw).toHaveBeenCalledTimes(2);
    expect(result.pairs).toEqual([['1', '2']]);
    expect(result.items[0]).toMatchObject({ idealQuantity: 4, minQuantity: 2, name: 'Leite' });
    expect(result.items[1].minQuantity).toBeUndefined();
  });

  it('SHOULD hash, store and read dismissals', async () => {
    raws.$queryRaw.mockResolvedValue([{ key: 'k' }]);
    models.stockGroupDismissal.findMany.mockResolvedValue([{ item_ids_hash: 'k' }]);
    const access = { owner: 'USER', ownerId: 'u' } as never;

    expect(await setup.groupKey(['b', 'a'])).toBe('k');
    await setup.dismissGroup(access, 'k');
    expect(await setup.findDismissedKeys(access)).toEqual(['k']);
    expect(models.stockGroupDismissal.upsert).toHaveBeenCalledTimes(1);
  });
});

describe('merge', () => {
  function seed(sources: object[] = [{ ...target, description: 'Leite B', id: 's1' }]) {
    raws.$queryRaw.mockResolvedValue([{ id: 's1' }, { id: 't' }]);
    models.stockItem.findUniqueOrThrow.mockResolvedValue(target);
    models.stockItem.findMany.mockResolvedValue(sources);
    models.stockItemBrand.findMany
      .mockResolvedValueOnce([{ description: null, name: 'Italac' }])
      .mockResolvedValueOnce([
        {
          archived_at: null,
          created_at: at,
          description: null,
          id: 'bd',
          is_default: true,
          name: 'Sem marca',
        },
        {
          archived_at: null,
          created_at: at,
          description: null,
          id: 'bi',
          is_default: false,
          name: 'Italac',
        },
      ]);
    models.stockShoppingListRow.findMany.mockResolvedValue([]);
  }

  it('SHOULD move brands (default renamed, name clash suffixed), lots, history and rows, delete the sources AND sync', async () => {
    seed();

    await setup.merge({
      idealQuantity: 6,
      minQuantity: 2,
      name: 'Leite',
      sourceItemIds: ['s1'],
      targetItemId: 't',
    });

    const updates = models.stockItemBrand.update.mock.calls.map((call) => call[0]);

    expect(updates[0]).toEqual({
      data: { is_default: false, item_id: 't', name: 'Leite B' },
      where: { id: 'bd' },
    });
    expect(updates[1].data.name).toBe('Italac (2)');
    for (const table of ['stockLot', 'stockMovement', 'stockPriceHistory', 'stockPurchaseRow']) {
      expect(models[table as keyof typeof models].updateMany).toHaveBeenCalledWith({
        data: { item_id: 't' },
        where: { item_id: 's1' },
      });
    }
    expect(models.stockItem.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['s1'] } } });
    expect(models.stockItem.update).toHaveBeenCalledWith({
      data: { description: 'Leite', ideal_quantity: 6, min_quantity: 2 },
      where: { id: 't' },
    });
    expect(mocks.sync).toHaveBeenCalledWith(expect.anything(), ['t'], { clearDismissal: true });
  });

  it('SHOULD sum the manual rows of the same list, repoint the others and drop the automatic ones', async () => {
    seed();
    models.stockShoppingListRow.findMany.mockResolvedValue([
      { id: 'r1', list_id: 'l', origin: 'MANUAL', quantity: 2 },
      { id: 'r2', list_id: 'l2', origin: 'MANUAL', quantity: 1 },
      { id: 'r3', list_id: 'l', origin: 'AUTO', quantity: 5 },
    ]);
    models.stockShoppingListRow.findFirst
      .mockResolvedValueOnce({ id: 'twin', origin: 'AUTO', quantity: 1 })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);

    await setup.merge({ sourceItemIds: ['s1'], targetItemId: 't' });

    expect(models.stockShoppingListRow.update).toHaveBeenCalledWith({
      data: { origin: 'AUTO_EDITED', quantity: 3 },
      where: { id: 'twin' },
    });
    expect(models.stockShoppingListRow.update).toHaveBeenCalledWith({
      data: { item_id: 't' },
      where: { id: 'r2' },
    });
    expect(models.stockShoppingListRow.delete).toHaveBeenCalledWith({ where: { id: 'r3' } });
  });

  it('SHOULD refuse owners or units that differ AND missing items', async () => {
    seed([{ ...target, id: 's1', owner_id: 'other' }]);
    await expect(setup.merge({ sourceItemIds: ['s1'], targetItemId: 't' })).rejects.toMatchObject({
      response: { code: 'MERGE_OWNER_MISMATCH' },
    });

    seed([{ ...target, id: 's1', unit: 'kilogram' }]);
    await expect(setup.merge({ sourceItemIds: ['s1'], targetItemId: 't' })).rejects.toMatchObject({
      response: { code: 'MERGE_UNIT_MISMATCH' },
    });

    raws.$queryRaw.mockResolvedValue([{ id: 't' }]);
    await expect(setup.merge({ sourceItemIds: ['s1'], targetItemId: 't' })).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe('split', () => {
  function seed(activeBrands = 2) {
    raws.$queryRaw.mockResolvedValue([{ id: 'i' }]);
    models.stockItem.findUniqueOrThrow.mockResolvedValue({
      ...target,
      category_id: 'c',
      id: 'i',
      warn_days_closed: 7,
      warn_days_opened: 1,
    });
    models.stockItemBrand.findFirst.mockResolvedValue({ archived_at: null, id: 'b1' });
    models.stockItemBrand.count.mockResolvedValue(activeBrands);
    models.stockItem.create.mockResolvedValue({ id: 'new' });
  }

  it('SHOULD create the item and move the brand, lots, movements, rows and history in one transaction', async () => {
    seed();

    expect(await setup.split({ brandId: 'b1', itemId: 'i', name: 'Leite Italac' })).toBe('new');
    expect(models.stockItem.create.mock.calls[0][0].data).toMatchObject({
      category_id: 'c',
      description: 'Leite Italac',
      unit: 'liter',
    });
    expect(models.stockItem.create.mock.calls[0][0].data).not.toHaveProperty('min_quantity');
    expect(models.stockItemBrand.update).toHaveBeenCalledWith({
      data: { item_id: 'new' },
      where: { id: 'b1' },
    });
    for (const table of ['stockLot', 'stockMovement', 'stockPurchaseRow', 'stockPriceHistory']) {
      expect(models[table as keyof typeof models].updateMany).toHaveBeenCalledWith({
        data: { item_id: 'new' },
        where: { brand_id: 'b1' },
      });
    }
    expect(mocks.sync).toHaveBeenCalledWith(expect.anything(), ['i', 'new']);
  });

  it('SHOULD keep the item name WHEN none is given', async () => {
    seed();
    await setup.split({ brandId: 'b1', itemId: 'i' });

    expect(models.stockItem.create.mock.calls[0][0].data.description).toBe('Leite');
  });

  it('SHOULD answer 422 LAST_BRAND, 404 for an unknown brand AND 404 for a missing item', async () => {
    seed(1);
    await expect(setup.split({ brandId: 'b1', itemId: 'i' })).rejects.toMatchObject({
      response: { code: 'LAST_BRAND' },
    });

    seed();
    models.stockItemBrand.findFirst.mockResolvedValue(null);
    await expect(setup.split({ brandId: 'x', itemId: 'i' })).rejects.toMatchObject({ status: 404 });

    raws.$queryRaw.mockResolvedValue([]);
    await expect(setup.split({ brandId: 'b1', itemId: 'i' })).rejects.toMatchObject({
      status: 404,
    });
  });
});
