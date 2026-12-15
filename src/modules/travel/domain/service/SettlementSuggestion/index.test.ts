import { planWaive, suggest } from '@travel/domain/service/SettlementSuggestion';

function nets(values: number[]) {
  return ['HOUSEHOLD', 'GROUP:g1', 'TRAVELER:t3'].slice(0, values.length).map((key, position) => ({
    key,
    net: values[position],
    position,
  }));
}

describe('SettlementSuggestion', () => {
  it('suggests Ana and Pedro -> Us 440 and Bia -> Us 890 for +1330/-440/-890', () => {
    expect(suggest(nets([133000, -44000, -89000]))).toEqual([
      { amount: 44000, from: 'GROUP:g1', to: 'HOUSEHOLD' },
      { amount: 89000, from: 'TRAVELER:t3', to: 'HOUSEHOLD' },
    ]);
  });

  it('returns at most n - 1 items', () => {
    const items = suggest([
      { key: 'A', net: 100, position: 0 },
      { key: 'B', net: 50, position: 1 },
      { key: 'C', net: -80, position: 2 },
      { key: 'D', net: -70, position: 3 },
    ]);

    expect(items.length).toBeLessThanOrEqual(3);
    expect(items.reduce((sum, item) => sum + item.amount, 0)).toBe(150);
  });

  it('puts the household first on ties', () => {
    const items = suggest([
      { key: 'GROUP:g1', net: 100, position: 1 },
      { key: 'HOUSEHOLD', net: 100, position: 0 },
      { key: 'TRAVELER:t3', net: -200, position: 2 },
    ]);

    expect(items[0]).toEqual({ amount: 100, from: 'TRAVELER:t3', to: 'HOUSEHOLD' });
  });

  it('counts one cent', () => {
    expect(suggest(nets([1, -1]))).toEqual([{ amount: 1, from: 'GROUP:g1', to: 'HOUSEHOLD' }]);
  });

  it('is empty when everything is zero', () => {
    expect(suggest(nets([0, 0, 0]))).toEqual([]);
  });

  it('plans a waive as one item per creditor, at most the debt', () => {
    expect(planWaive({ groupKey: 'TRAVELER:t3', nets: nets([133000, -44000, -89000]) })).toEqual([
      { amount: 89000, to: 'HOUSEHOLD' },
    ]);
  });

  it('splits a waive across several creditors in suggestion order', () => {
    const plan = planWaive({
      groupKey: 'C',
      nets: [
        { key: 'A', net: 60, position: 0 },
        { key: 'B', net: 40, position: 1 },
        { key: 'C', net: -100, position: 2 },
      ],
    });

    expect(plan).toEqual([
      { amount: 60, to: 'A' },
      { amount: 40, to: 'B' },
    ]);
  });

  it('plans nothing when the group does not owe', () => {
    expect(planWaive({ groupKey: 'HOUSEHOLD', nets: nets([133000, -44000, -89000]) })).toEqual([]);
  });
});
