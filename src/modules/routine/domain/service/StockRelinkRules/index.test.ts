import { plan } from './index';

describe('StockRelinkRules', () => {
  const links = [
    { itemId: 'old-1', quantity: 1, taskId: 't1', taskName: 'Feed', unit: 'kilogram' },
    { itemId: 'old-2', quantity: 1, taskId: 't1', taskName: 'Feed', unit: 'unit' },
  ];

  it('SHOULD follow the name key across case and accent', () => {
    const result = plan({
      candidates: [{ description: 'racao ', id: 'new-1', unit: 'kilogram' }],
      itemNames: new Map([['old-1', 'Ração']]),
      links: [links[0]],
    });

    expect(result).toEqual({
      cleared: [],
      moves: [{ fromItemId: 'old-1', taskId: 't1', toItemId: 'new-1' }],
    });
  });

  it('SHOULD clear a link whose unit differs or that has no match', () => {
    const result = plan({
      candidates: [{ description: 'Racao', id: 'new-1', unit: 'liter' }],
      itemNames: new Map([
        ['old-1', 'Racao'],
        ['old-2', 'Soap'],
      ]),
      links,
    });

    expect(result.moves).toEqual([]);
    expect(result.cleared).toEqual([
      { itemName: 'Racao', taskId: 't1', taskName: 'Feed' },
      { itemName: 'Soap', taskId: 't1', taskName: 'Feed' },
    ]);
  });

  it('SHOULD clear the second link that lands on the same target', () => {
    const result = plan({
      candidates: [{ description: 'Racao', id: 'new-1', unit: 'kilogram' }],
      itemNames: new Map([
        ['old-1', 'Racao'],
        ['old-3', 'RACAO'],
      ]),
      links: [links[0], { ...links[0], itemId: 'old-3' }],
    });

    expect(result.moves).toHaveLength(1);
    expect(result.cleared).toEqual([{ itemName: 'RACAO', taskId: 't1', taskName: 'Feed' }]);
  });
});
