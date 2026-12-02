import { groupSimilar, suggestName } from './index';

function item(id: string, name: string, extra = {}) {
  return {
    id,
    name,
    owner: 'USER',
    ownerId: 'u1',
    quantity: 1,
    unit: 'liter',
    ...extra,
  };
}
function sameFirstWord(a: { name: string }, b: { name: string }) {
  return a.name.slice(0, 4).toLowerCase() === b.name.slice(0, 4).toLowerCase();
}

describe('suggestName', () => {
  it('SHOULD pick the first word shared by most items', () => {
    expect(suggestName(['Leite integral Italac', 'Leite Piracanjuba', 'Leitinho 200 ml'])).toBe(
      'Leite',
    );
  });

  it('SHOULD pick the shortest name WHEN no first word is shared', () => {
    expect(suggestName(['Arroz branco', 'Arroz'.replace('Arroz', 'Grão')])).toBe('Grão');
  });
});

describe('groupSimilar', () => {
  it('SHOULD group similar items and sum/max the quantities', () => {
    const groups = groupSimilar(
      [
        item('1', 'Leite integral Italac', { idealQuantity: 4, minQuantity: 2 }),
        item('2', 'Leite Piracanjuba', { idealQuantity: 3, minQuantity: 2 }),
        item('3', 'Arroz'),
      ],
      sameFirstWord,
    );

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      idealQuantity: 4,
      minQuantity: 2,
      suggestedName: 'Leite',
      sumIdealQuantity: 7,
      sumMinQuantity: 4,
    });
    expect(groups[0].items.map((candidate) => candidate.id)).toEqual(['1', '2']);
  });

  it('SHOULD never group different units or owners', () => {
    const groups = groupSimilar(
      [
        item('1', 'Leite A'),
        item('2', 'Leite B', { unit: 'unit' }),
        item('3', 'Leite C', { ownerId: 'u2' }),
      ],
      sameFirstWord,
    );

    expect(groups).toEqual([]);
  });

  it('SHOULD link items transitively', () => {
    function chain(a: { name: string }, b: { name: string }) {
      return [a.name, b.name].sort().join() === 'a,b' || [a.name, b.name].sort().join() === 'b,c';
    }

    expect(
      groupSimilar([item('1', 'a'), item('2', 'b'), item('3', 'c')], chain)[0].items,
    ).toHaveLength(3);
  });
});
