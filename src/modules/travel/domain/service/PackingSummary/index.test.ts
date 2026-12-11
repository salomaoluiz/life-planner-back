import { packingItemFixture } from '@travel/domain/entity/mocks/packing.fixture';

import { comparePackingItems, rowsFromItems, summarizeRows } from './index';

describe('PackingSummary', () => {
  const items = [
    packingItemFixture({ id: '1', packedAt: new Date(), toBuy: true }),
    packingItemFixture({
      category: 'Roupas',
      id: '2',
      updatedAt: new Date('2026-12-05T00:00:00Z'),
    }),
    packingItemFixture({ category: 'Afazeres', categoryKey: 'afazeres', id: '3', name: 'Zip' }),
  ];

  it('SHOULD count totals AND order categories presets first', () => {
    const summary = summarizeRows(rowsFromItems(items));

    expect(summary.counts).toEqual({ packed: 1, toBuy: 1, total: 3 });
    expect(summary.categories.map((category) => category.key)).toEqual(['clothes', 'afazeres']);
    expect(summary.categories[0]).toMatchObject({ packed: 1, preset: 'CLOTHES', total: 2 });
  });
  it('SHOULD show the most recent spelling of a category key', () => {
    expect(rowsFromItems(items).find((row) => row.categoryKey === 'clothes')?.category).toBe(
      'Roupas',
    );
  });
  it('SHOULD sort items by category, name then id', () => {
    const sorted = [...items, packingItemFixture({ id: '0', name: 'Belt' })].sort(
      comparePackingItems,
    );

    expect(sorted.map((item) => item.id)).toEqual(['0', '1', '2', '3']);
  });
});
