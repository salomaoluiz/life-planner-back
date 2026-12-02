import BrandEntity from '@stock/domain/entity/BrandEntity';

import { estimateUnitPrice, pickBrandPrices } from './index';

const today = new Date('2026-12-01T00:00:00.000Z');
function brand(id: string, name: string, price?: number) {
  return new BrandEntity({
    barcodes: [],
    createdAt: day('2026-01-01'),
    estimatedUnitPriceCents: price,
    id,
    isDefault: false,
    itemId: 'item',
    name,
    updatedAt: day('2026-01-01'),
  });
}
function day(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}
function point(brandId: string, marketId: string, date: string, unitPriceCents: number) {
  return {
    brandId,
    date: day(date),
    marketId,
    marketName: `Mercado ${marketId}`,
    unitPriceCents,
  };
}

describe('pickBrandPrices', () => {
  const brands = [brand('a', 'Italac'), brand('b', 'Piracanjuba')];

  it('SHOULD flag the lowest recent price as cheapest', () => {
    const hints = pickBrandPrices(
      [point('a', 'm1', '2026-11-20', 429), point('b', 'm1', '2026-11-25', 499)],
      brands,
      today,
    );

    expect(hints.map((hint) => [hint.brandId, hint.cheapest])).toEqual([
      ['a', true],
      ['b', false],
    ]);
  });

  it('SHOULD use the latest price of the brand in the market, else overall', () => {
    const hints = pickBrandPrices(
      [
        point('a', 'm1', '2026-11-01', 400),
        point('a', 'm2', '2026-11-20', 450),
        point('b', 'm2', '2026-11-20', 480),
      ],
      brands,
      today,
      'm1',
    );

    expect(hints[0]).toMatchObject({ brandId: 'a', marketId: 'm1', unitPriceCents: 400 });
    expect(hints[1]).toMatchObject({ brandId: 'b', marketId: 'm2', unitPriceCents: 480 });
  });

  it('SHOULD ignore prices older than 90 days for the cheapest flag', () => {
    const hints = pickBrandPrices(
      [point('a', 'm1', '2026-06-01', 100), point('b', 'm1', '2026-11-25', 499)],
      brands,
      today,
    );

    expect(hints.map((hint) => hint.cheapest)).toEqual([false, true]);
  });

  it('SHOULD skip brands without a price and archived brands', () => {
    const archived = new BrandEntity({ ...brand('c', 'Antiga'), archivedAt: today });

    expect(
      pickBrandPrices([point('c', 'm1', '2026-11-25', 1)], [archived, ...brands], today),
    ).toEqual([]);
  });
});

describe('estimateUnitPrice', () => {
  const brands = [brand('a', 'Italac', 500), brand('b', 'Piracanjuba')];
  const hints = pickBrandPrices([point('b', 'm1', '2026-11-25', 480)], brands, today);

  it('SHOULD use the price of the last bought brand', () => {
    expect(estimateUnitPrice('b', hints, brands)).toEqual({
      source: 'HISTORY',
      unitPriceCents: 480,
    });
  });

  it('SHOULD fall back to the brand typed estimate', () => {
    expect(estimateUnitPrice('a', hints, brands)).toEqual({
      source: 'MANUAL',
      unitPriceCents: 500,
    });
  });

  it('SHOULD fall back to the cheapest priced brand', () => {
    expect(estimateUnitPrice(undefined, hints, brands)).toEqual({
      source: 'HISTORY',
      unitPriceCents: 480,
    });
  });

  it('SHOULD return undefined WHEN no brand has a price', () => {
    expect(estimateUnitPrice(undefined, [], [brand('a', 'Italac')])).toBeUndefined();
  });
});
