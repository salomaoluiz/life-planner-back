import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { brand, shoppingList, shoppingRow } from '@stock/application/mocks/stock.mocks';
import { StockUnits } from '@stock/domain/entity/StockEntity';

import { toRowView } from './index';

const today = new Date('2026-12-01T00:00:00.000Z');
function day(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}
const list = shoppingList('l');
function milk(extra: object = {}) {
  return {
    brands: [
      brand('b1', { description: 'Integral 1 L', name: 'Italac' }),
      brand('b2', { estimatedUnitPriceCents: 500, name: 'Piracanjuba' }),
    ],
    description: 'Leite',
    id: 'milk',
    owner: OwnerType.USER,
    ownerId: 'user-id',
    pricePoints: [
      {
        brandId: 'b1',
        date: day('2026-11-20'),
        marketId: 'm1',
        marketName: 'Mercado A',
        unitPriceCents: 429,
      },
      {
        brandId: 'b1',
        date: day('2026-10-01'),
        marketId: 'm1',
        marketName: 'Mercado A',
        unitPriceCents: 400,
      },
    ],
    quantity: 1,
    unit: StockUnits.LITER,
    ...extra,
  };
}

it('SHOULD show a price hint per brand with the cheapest flagged', () => {
  const view = toRowView(
    shoppingRow('r', list, { item: milk() as never, quantity: 2 }),
    [],
    undefined,
    today,
  );

  expect(view.brandPrices).toEqual([
    expect.objectContaining({
      brandId: 'b1',
      cheapest: true,
      label: 'Italac · Integral 1 L',
      marketName: 'Mercado A',
      unitPriceCents: 429,
    }),
  ]);
});

it('SHOULD estimate with the price of the brand bought last (history), else its typed estimate', () => {
  const history = toRowView(
    shoppingRow('r', list, { item: milk({ lastEntryBrandId: 'b1' }) as never, quantity: 2 }),
    [],
    undefined,
    today,
  );
  const typed = toRowView(
    shoppingRow('r', list, { item: milk({ lastEntryBrandId: 'b2' }) as never, quantity: 2 }),
    [],
    undefined,
    today,
  );

  expect(history).toMatchObject({
    estimateCents: 858,
    priceSource: 'HISTORY_ANY_MARKET',
    unitPriceCents: 429,
  });
  expect(typed).toMatchObject({ estimateCents: 1000, priceSource: 'MANUAL', unitPriceCents: 500 });
});

it('SHOULD fall back to the cheapest priced brand, else no price, and omit the hints WHEN none', () => {
  const cheapest = toRowView(
    shoppingRow('r', list, { item: milk() as never }),
    [],
    undefined,
    today,
  );
  const none = toRowView(
    shoppingRow('r', list, { item: milk({ brands: [brand('b1')], pricePoints: [] }) as never }),
    [],
    undefined,
    today,
  );

  expect(cheapest.unitPriceCents).toBe(429);
  expect(none).toMatchObject({ priceSource: 'NONE' });
  expect(none.brandPrices).toBeUndefined();
});

it('SHOULD keep the price of a text row on the row', () => {
  const view = toRowView(shoppingRow('r', list, { price: 1800 }), [], undefined, today);

  expect(view).toMatchObject({ priceSource: 'MANUAL', unitPriceCents: 1800 });
  expect(view.brandPrices).toBeUndefined();
});
