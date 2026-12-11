import { packingItemFixture } from '@travel/domain/entity/mocks/packing.fixture';

import { packingTemplateFromTrip } from './index';

function brush(id: string, travelerId: null | string) {
  return packingItemFixture({
    category: 'Higiene',
    categoryKey: 'higiene',
    id,
    name: 'Escova de dentes',
    nameKey: 'escova de dentes',
    toBuy: true,
    travelerId,
  });
}

describe('PackingTemplateFromTrip', () => {
  it('SHOULD merge the same item of several travelers into one perTraveler item', () => {
    const result = packingTemplateFromTrip([brush('1', 'a'), brush('2', 'b'), brush('3', 'c')]);

    expect(result).toEqual([
      expect.objectContaining({ name: 'Escova de dentes', perTraveler: true }),
    ]);
  });
  it('SHOULD drop the traveler of other items AND keep notes and quantity', () => {
    const result = packingTemplateFromTrip([
      brush('1', 'a'),
      packingItemFixture({ id: '9', notes: 'blue', quantity: 3 }),
    ]);

    expect(result).toHaveLength(2);
    expect(result[0].perTraveler).toBe(false);
    expect(result[1]).toMatchObject({ notes: 'blue', perTraveler: false, quantity: 3 });
    expect(result[1]).not.toHaveProperty('toBuy');
  });
});
