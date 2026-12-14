import { PackingQuantityMode } from '@travel/domain/enum';

import { expandPackingApply, expandPackingItem, PackingLimitError } from './index';

const travelers = [{ id: 'ana' }, { id: 'leo' }];
const toothbrush = { category: 'Higiene', name: 'Escova de dentes', perTraveler: true };
const socks = {
  category: 'Roupas',
  name: ' Meias ',
  perTraveler: false,
  quantity: 4,
  quantityMode: PackingQuantityMode.FIXED,
};

describe('PackingApply', () => {
  it('SHOULD expand a perTraveler item to one per traveler AND the others to the target', () => {
    expect(expandPackingItem(toothbrush, travelers, null).map((item) => item.travelerId)).toEqual([
      'ana',
      'leo',
    ]);
    expect(expandPackingItem(socks, travelers, 'ana')).toEqual([
      expect.objectContaining({ name: 'Meias', nameKey: 'meias', quantity: 4, travelerId: 'ana' }),
    ]);
  });
  it('SHOULD skip duplicates of existing items AND of the same batch', () => {
    const result = expandPackingApply({
      existing: [{ categoryKey: 'higiene', nameKey: 'escova de dentes', travelerId: 'ana' }],
      limit: 300,
      target: 'ana',
      templates: [[toothbrush, socks], [socks]],
      travelers,
    });

    expect(result.skipped).toBe(2);
    expect(result.toCreate.map((item) => `${item.nameKey}:${item.travelerId}`)).toEqual([
      'escova de dentes:leo',
      'meias:ana',
    ]);
  });
  it('SHOULD refuse a batch that would pass the limit AND write nothing', () => {
    expect(() =>
      expandPackingApply({
        existing: Array.from({ length: 299 }, (_, index) => ({
          categoryKey: 'x',
          nameKey: `n${index}`,
          travelerId: null,
        })),
        limit: 300,
        target: null,
        templates: [
          Array.from({ length: 5 }, (_, i) => ({
            category: 'y',
            name: `m${i}`,
            perTraveler: false,
          })),
        ],
        travelers,
      }),
    ).toThrow(PackingLimitError);
  });
});
