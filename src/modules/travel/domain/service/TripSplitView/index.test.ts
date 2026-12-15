import { TripShareMode, TripShareState, TripShareTargetKind } from '@travel/domain/enum';

import { buildSplitView, ViewTarget } from './index';

const groups = [
  { key: 'HOUSEHOLD', name: null, travelerIds: ['m1', 'm2'] },
  { key: 'GROUP:g', name: 'Ana e Pedro', travelerIds: ['a', 'p'] },
  { key: 'TRAVELER:b', name: null, travelerIds: ['b'] },
];
const positions = new Map([
  ['a', 2],
  ['b', 4],
  ['m1', 0],
  ['m2', 1],
  ['p', 3],
]);

function share(
  id: string,
  kind: TripShareTargetKind,
  people: string[],
  mode = TripShareMode.EQUAL,
) {
  return {
    id: `share-${id}`,
    mode,
    people: people.map((travelerId) => ({ amount: null, travelerId, weight: null })),
    state: TripShareState.SHARED,
    target: { id, kind },
    tripId: 't',
  };
}
function target(overrides: Partial<ViewTarget> = {}): ViewTarget {
  return {
    amountBrl: 10000,
    categoryId: 'cat',
    date: '2027-03-10',
    description: 'Dinner',
    estimated: false,
    id: 'tx-1',
    kind: TripShareTargetKind.TRANSACTION,
    projected: false,
    ...overrides,
  };
}

describe('buildSplitView', () => {
  it('SHOULD split R$ 100.00 by 3 paid by the household AND keep the balances at zero', () => {
    const view = buildSplitView({
      groups,
      guestExpenses: [],
      positions,
      shares: [share('tx-1', TripShareTargetKind.TRANSACTION, ['m1', 'a', 'b'])],
      targets: [target()],
    });

    expect(view.items[0].people.map((person) => person.part)).toEqual([3334, 3333, 3333]);
    expect(view.items[0].ourShare).toBe(3334);
    expect(view.balance.groups.map((group) => group.net)).toEqual([6666, -3333, -3333]);
    expect(view.totals).toEqual(expect.objectContaining({ divided: 10000, householdCost: 3334 }));
  });

  it('SHOULD count undecided and ours targets fully in the household cost', () => {
    const view = buildSplitView({
      groups,
      guestExpenses: [],
      positions,
      shares: [
        {
          ...share('tx-2', TripShareTargetKind.TRANSACTION, []),
          mode: null,
          state: TripShareState.OURS,
        },
      ],
      targets: [target({ amountBrl: 5000, id: 'tx-1' }), target({ amountBrl: 7000, id: 'tx-2' })],
    });

    expect(view.totals.householdCost).toBe(12000);
    expect(view.counts).toEqual({ guestExpenses: 0, ours: 1, shared: 0, undecided: 1 });
  });

  it('SHOULD raise what the household owes with a guest expense paid by a guest', () => {
    const view = buildSplitView({
      groups,
      guestExpenses: [
        {
          amount: 190000,
          amountBrl: 10500,
          categoryId: null,
          currency: 'CLP',
          date: '2027-03-14',
          description: 'Winery tour',
          fxRate: '0.0553',
          fxRateSource: 'AWESOMEAPI',
          id: 'ge-1',
          notes: null,
          paidByTravelerId: 'b',
          tripId: 't',
        },
      ],
      positions,
      shares: [share('ge-1', TripShareTargetKind.GUEST_EXPENSE, ['m1', 'm2', 'b'])],
      targets: [],
    });

    const net = Object.fromEntries(view.balance.groups.map((group) => [group.key, group.net]));

    expect(net).toEqual({ 'GROUP:g': 0, HOUSEHOLD: -7000, 'TRAVELER:b': 7000 });
    expect(view.totals).toEqual(
      expect.objectContaining({ householdCost: 7000, paidByOthers: 10500 }),
    );
    expect(view.counts.guestExpenses).toBe(1);
  });

  it('SHOULD show a split whole OR by part, never both', () => {
    const whole = target({
      amountBrl: 28000,
      id: 'split',
      kind: TripShareTargetKind.SPLIT,
      partCount: 2,
    });
    const parts = [
      target({ amountBrl: 18000, id: 'p1', parentSplitId: 'split' }),
      target({ amountBrl: 10000, id: 'p2', parentSplitId: 'split' }),
    ];

    const undecided = buildSplitView({
      groups,
      guestExpenses: [],
      positions,
      shares: [],
      targets: [whole, ...parts],
    });

    expect(undecided.items.map((item) => item.target.id)).toEqual(['split']);
    expect(undecided.items[0].parts).toEqual({ shared: 0, total: 2 });

    const byPart = buildSplitView({
      groups,
      guestExpenses: [],
      positions,
      shares: [share('p1', TripShareTargetKind.TRANSACTION, ['m1', 'a'])],
      targets: [whole, ...parts],
    });

    expect(byPart.items.map((item) => item.target.id).sort()).toEqual(['p1', 'p2']);
  });

  it('SHOULD flag amounts that no longer close AND count a projected target as zero', () => {
    const view = buildSplitView({
      groups,
      guestExpenses: [],
      positions,
      shares: [
        {
          id: 's',
          mode: TripShareMode.AMOUNTS,
          people: [
            { amount: 6000, travelerId: 'm1', weight: null },
            { amount: 4000, travelerId: 'a', weight: null },
          ],
          state: TripShareState.SHARED,
          target: { id: 'tx-1', kind: TripShareTargetKind.TRANSACTION },
          tripId: 't',
        },
        share('tx-2', TripShareTargetKind.TRANSACTION, ['m1', 'a']),
      ],
      targets: [
        target({ amountBrl: 20000 }),
        target({ amountBrl: 9000, id: 'tx-2', projected: true }),
      ],
    });

    expect(view.items.find((item) => item.target.id === 'tx-1')?.amountsAdjusted).toBe(true);
    expect(view.totals.projectedShared).toBe(1);
    expect(view.items.find((item) => item.target.id === 'tx-2')?.ourShare).toBe(0);
  });
});
