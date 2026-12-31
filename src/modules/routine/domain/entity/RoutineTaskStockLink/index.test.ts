import { sortedLinks } from '@routine/domain/entity/RoutineTaskStockLink';

describe('sortedLinks', () => {
  it('SHOULD order the links by position without changing the input', () => {
    const links = [
      { itemId: 'b', position: 1, quantity: 2, unit: 'unit' as const },
      { itemId: 'a', position: 0, quantity: 0.2, unit: 'kilogram' as const },
    ];

    expect(sortedLinks(links).map((link) => link.itemId)).toEqual(['a', 'b']);
    expect(links[0].itemId).toBe('b');
  });

  it('SHOULD return an empty list for no links', () => {
    expect(sortedLinks([])).toEqual([]);
  });
});
