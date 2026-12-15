import { applySettlements } from '@travel/domain/service/TripSettlementBalance';

const base = [
  { key: 'HOUSEHOLD', net: 183000, paid: 0, share: 0 },
  { key: 'GROUP:g1', net: -94000, paid: 0, share: 0 },
  { key: 'TRAVELER:t3', net: -89000, paid: 0, share: 0 },
];

describe('TripSettlementBalance', () => {
  it('discounts a payment: +1830/-940/-890 and 500 from Ana and Pedro becomes +1330/-440/-890', () => {
    const result = applySettlements({
      groups: base,
      settlements: [{ amountBrl: 50000, fromKey: 'GROUP:g1', toKey: 'HOUSEHOLD' }],
    });

    expect(result.groups.map((group) => group.net)).toEqual([133000, -44000, -89000]);
    expect(result.groups.reduce((sum, group) => sum + group.net, 0)).toBe(0);
    expect(result.groups[1]).toMatchObject({ paidOut: 50000, splitNet: -94000 });
    expect(result.groups[0]).toMatchObject({ received: 50000 });
  });

  it('flags settled groups when net is zero', () => {
    const result = applySettlements({
      groups: base,
      settlements: [{ amountBrl: 94000, fromKey: 'GROUP:g1', toKey: 'HOUSEHOLD' }],
    });

    expect(result.groups[1].settled).toBe(true);
    expect(result.groups[0].settled).toBe(false);
  });

  it('overpaying flips the sign and still sums to zero', () => {
    const result = applySettlements({
      groups: base,
      settlements: [{ amountBrl: 100000, fromKey: 'GROUP:g1', toKey: 'HOUSEHOLD' }],
    });

    expect(result.groups[1].net).toBe(6000);
    expect(result.groups.reduce((sum, group) => sum + group.net, 0)).toBe(0);
  });

  it('ignores settlements with an unknown group', () => {
    const result = applySettlements({
      groups: base,
      settlements: [{ amountBrl: 100, fromKey: 'GONE', toKey: 'HOUSEHOLD' }],
    });

    expect(result.groups.map((group) => group.net)).toEqual([183000, -94000, -89000]);
  });
});
