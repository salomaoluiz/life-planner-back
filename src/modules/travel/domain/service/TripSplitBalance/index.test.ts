import { balance } from '@travel/domain/service/TripSplitBalance';

const groups = [
  { key: 'HOUSEHOLD', name: null, travelerIds: ['m1', 'm2'] },
  { key: 'GROUP:g', name: 'Ana e Pedro', travelerIds: ['a', 'p'] },
  { key: 'TRAVELER:b', name: null, travelerIds: ['b'] },
];

describe('balance', () => {
  it('computes paid, share and net per group and they sum to zero', () => {
    const result = balance({
      groups,
      targets: [
        {
          amountBrl: 30000,
          parts: [
            { part: 10000, travelerId: 'm1' },
            { part: 10000, travelerId: 'a' },
            { part: 10000, travelerId: 'b' },
          ],
          payerGroupKey: 'HOUSEHOLD',
        },
        {
          amountBrl: 9000,
          parts: [
            { part: 4500, travelerId: 'm2' },
            { part: 4500, travelerId: 'p' },
          ],
          payerGroupKey: 'GROUP:g',
          payerTravelerId: 'a',
        },
      ],
    });

    expect(result.groups).toEqual([
      { key: 'HOUSEHOLD', net: 30000 - 14500, paid: 30000, share: 14500 },
      { key: 'GROUP:g', net: 9000 - 14500, paid: 9000, share: 14500 },
      { key: 'TRAVELER:b', net: -10000, paid: 0, share: 10000 },
    ]);
    expect(result.groups.reduce((sum, group) => sum + group.net, 0)).toBe(0);
    expect(result.people.find((person) => person.travelerId === 'a')).toEqual({
      paid: 9000,
      share: 10000,
      travelerId: 'a',
    });
  });

  it('lowers the share on a negative amount (a refund)', () => {
    const result = balance({
      groups,
      targets: [
        {
          amountBrl: -6000,
          parts: [
            { part: -3000, travelerId: 'm1' },
            { part: -3000, travelerId: 'b' },
          ],
          payerGroupKey: 'HOUSEHOLD',
        },
      ],
    });

    expect(result.groups[2]).toEqual({ key: 'TRAVELER:b', net: 3000, paid: 0, share: -3000 });
  });

  it('returns zeros when there are no targets', () => {
    expect(balance({ groups, targets: [] }).groups.every((group) => group.net === 0)).toBe(true);
  });
});
