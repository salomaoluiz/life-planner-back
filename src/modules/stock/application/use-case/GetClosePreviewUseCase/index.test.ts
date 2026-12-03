import { purchase } from '@stock/application/mocks/stock.mocks';

import { day, item, lot, mocks, purchaseRow, setup } from './index.mocks';

const base = { accessibleOwners: mocks.accessibleOwners, id: 'p' };

it('SHOULD list the missing prices, the missing weights AND the new items with a suggestion', async () => {
  mocks.purchases.findRows.mockResolvedValue([
    purchaseRow('a', {
      item: { categoryId: 'c1', description: 'Rice', id: 'i', unit: 'unit' as never },
      itemId: 'i',
      lineTotalCents: 600,
    }),
    purchaseRow('b', { description: 'Candle', unit: 'unit' as never }),
    purchaseRow('c', {
      item: { description: 'Beans', id: 'i3', unit: 'kilogram' as never },
      itemId: 'i3',
    }),
    purchaseRow('gone', { state: 'NOT_FOUND' }),
  ]);
  mocks.suggest.execute.mockResolvedValue([{ description: 'Vela', id: 'vela' }]);

  const preview = await setup.execute(base);

  expect(preview.missingPrices).toEqual(['b', 'c']);
  expect(preview.unknownWeight).toEqual(['c']);
  expect(preview.newItems).toEqual([
    {
      description: 'Candle',
      rowId: 'b',
      suggestion: { description: 'Vela', itemId: 'vela' },
      unit: 'unit',
    },
  ]);
  expect(preview.financeParts).toBeNull();
});

it('SHOULD suggest an expiration from the dated lots of the last 12 months', async () => {
  mocks.purchases.findRows.mockResolvedValue([
    purchaseRow('a', {
      item: { description: 'Milk', id: 'i', unit: 'unit' as never },
      itemId: 'i',
      lineTotalCents: 100,
    }),
  ]);
  mocks.stock.findById.mockResolvedValue(
    item([lot('l1', 1, { expirationDate: day('2026-07-11'), purchaseDate: day('2026-07-01') })]),
  );

  const preview = await setup.execute(base);

  expect(preview.expirations).toEqual([{ rowId: 'a', suggestedDate: day('2026-11-20') }]);
});

it('SHOULD build the finance parts WHEN the receipt total is sent AND report the rule that fails', async () => {
  mocks.purchases.findRows.mockResolvedValue([
    purchaseRow('a', {
      item: { categoryId: 'c1', description: 'Rice', id: 'i', unit: 'unit' as never },
      itemId: 'i',
      lineTotalCents: 600,
    }),
  ]);

  expect((await setup.execute({ ...base, receiptTotalCents: 600 })).financeParts).toEqual([
    { categoryId: 'fin-food', kind: 'CATEGORY', valueCents: 600 },
  ]);

  mocks.purchases.findRows.mockResolvedValue([purchaseRow('a'), purchaseRow('b')]);
  const failed = await setup.execute({ ...base, receiptTotalCents: 600 });

  expect(failed.financeParts).toBeNull();
  expect(failed.financeError).toBe('PURCHASE_PRICE_REQUIRED');
});

it('SHOULD ask for the default finance category WHEN the list has none and a row has no mapping', async () => {
  mocks.lists.findById.mockResolvedValue(undefined);
  mocks.purchases.findRows.mockResolvedValue([purchaseRow('a', { lineTotalCents: 100 })]);

  expect((await setup.execute(base)).needsDefaultFinanceCategory).toBe(true);
});

it('SHOULD list the rows in another unit WHEN the item is no longer empty (spec 137 FR 10)', async () => {
  mocks.purchases.findRows.mockResolvedValue([
    purchaseRow('a', {
      item: { description: 'Cheese', id: 'i', stock: 2, unit: 'unit' as never },
      itemId: 'i',
      unit: 'kilogram' as never,
    }),
    purchaseRow('b', {
      item: { description: 'Milk', id: 'i2', stock: 0, unit: 'unit' as never },
      itemId: 'i2',
      unit: 'liter' as never,
    }),
  ]);

  const preview = await setup.execute(base);

  expect(preview.unitConflicts).toEqual([
    {
      description: 'Cheese',
      itemId: 'i',
      itemQuantity: 2,
      itemUnit: 'unit',
      rowId: 'a',
      rowUnit: 'kilogram',
    },
  ]);
});

it('SHOULD return the saved draft reconciled with the cart AND count what changed (spec 138)', async () => {
  const updatedAt = new Date('2026-12-02T12:00:00.000Z');

  mocks.purchases.findById.mockResolvedValue(
    purchase('p', {
      closingDraft: {
        rows: { a: { unitPriceCents: 100 }, gone: { unitPriceCents: 9 } },
        step: 'PAYMENT',
        version: 1,
      },
      closingDraftUpdatedAt: updatedAt,
      closingDraftUpdatedBy: { id: 'u', name: 'Ana' },
    }),
  );
  mocks.purchases.findRows.mockResolvedValue([
    purchaseRow('a', { description: 'Rice', lineTotalCents: 100 }),
    purchaseRow('new', { description: 'Beans' }),
  ]);

  const preview = await setup.execute(base);

  expect(preview.draft).toEqual({
    rows: { a: { unitPriceCents: 100 } },
    step: 'PAYMENT',
    version: 1,
  });
  expect(preview.draftChanges).toEqual({ added: 1, removed: 1 });
  expect(preview).toMatchObject({ draftUpdatedAt: updatedAt, draftUpdatedBy: { name: 'Ana' } });
});

it('SHOULD answer no draft AND no changes WHEN none was saved', async () => {
  const preview = await setup.execute(base);

  expect(preview).toMatchObject({
    draft: null,
    draftChanges: { added: 0, removed: 0 },
    draftUpdatedAt: null,
  });
});
