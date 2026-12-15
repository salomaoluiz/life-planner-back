import { TripSettlementEntity } from '@travel/domain/entity/TripSettlementEntity';
import { TripSettlementFinanceMode, TripSettlementKind } from '@travel/domain/enum';
import { buildSettlementView } from '@travel/domain/service/TripSettlementView';

const groups = [
  { key: 'HOUSEHOLD', name: null, travelerIds: ['m1'] },
  { key: 'GROUP:g1', name: 'Ana e Pedro', travelerIds: ['t1', 't2'] },
  { key: 'TRAVELER:t3', name: null, travelerIds: ['t3'] },
];
const balances = [
  { key: 'HOUSEHOLD', net: 183000, paid: 0, share: 0 },
  { key: 'GROUP:g1', net: -94000, paid: 0, share: 0 },
  { key: 'TRAVELER:t3', net: -89000, paid: 0, share: 0 },
];

function settlement(overrides: Partial<TripSettlementEntity>): TripSettlementEntity {
  return {
    amount: 50000,
    amountBrl: 50000,
    createdBy: null,
    currency: 'BRL',
    date: '2027-03-22',
    financeMode: TripSettlementFinanceMode.NONE,
    from: { household: false, travelerIds: ['t1', 't2'] },
    fxRate: null,
    fxRateSource: null,
    id: 'settlement-1',
    kind: TripSettlementKind.PAYMENT,
    linkedPreviousCategoryId: null,
    note: null,
    to: { household: true, travelerIds: [] },
    transactionId: null,
    tripId: 'trip-id',
    ...overrides,
  };
}

describe('TripSettlementView', () => {
  it('applies a payment and suggests the rest (spec 160 acceptance example)', () => {
    const view = buildSettlementView({
      balances,
      groups,
      hasSplitData: true,
      settlements: [settlement({})],
    });

    expect(view.groups.map((group) => group.net)).toEqual([133000, -44000, -89000]);
    expect(view.summary.suggestion).toEqual([
      { amount: 44000, from: 'GROUP:g1', to: 'HOUSEHOLD' },
      { amount: 89000, from: 'TRAVELER:t3', to: 'HOUSEHOLD' },
    ]);
    expect(view.summary).toMatchObject({
      allSettled: false,
      count: 1,
      leftToSettle: 133000,
      received: 50000,
    });
    expect(view.summary.last).toMatchObject({ from: 'GROUP:g1', to: 'HOUSEHOLD' });
  });

  it('marks all settled when every net is zero, with no suggestion', () => {
    const view = buildSettlementView({
      balances,
      groups,
      hasSplitData: true,
      settlements: [
        settlement({ amountBrl: 94000, id: 'a' }),
        settlement({ amountBrl: 89000, from: { household: false, travelerIds: ['t3'] }, id: 'b' }),
      ],
    });

    expect(view.summary.allSettled).toBe(true);
    expect(view.summary.suggestion).toEqual([]);
    expect(view.groups.every((group) => group.settled)).toBe(true);
  });

  it('is not settled when there is nothing shared and nothing settled', () => {
    const view = buildSettlementView({
      balances: balances.map((group) => ({ ...group, net: 0 })),
      groups,
      hasSplitData: false,
      settlements: [],
    });

    expect(view.summary.allSettled).toBe(false);
  });

  it('leaves an internal settlement out of every balance', () => {
    const view = buildSettlementView({
      balances,
      groups,
      hasSplitData: true,
      settlements: [
        settlement({
          from: { household: false, travelerIds: ['t1'] },
          to: { household: false, travelerIds: ['t2'] },
        }),
      ],
    });

    expect(view.resolved[0].internal).toBe(true);
    expect(view.groups.map((group) => group.net)).toEqual([183000, -94000, -89000]);
  });
});
