import { TripRow } from '@finance/domain/entity/TripLink';
import { SystemCategoryKey, TransactionType } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { buildShareTargets } from './index';

function row(overrides: Partial<TripRow> = {}): TripRow {
  return {
    accountId: null,
    accountName: null,
    amountEstimated: false,
    bookingId: null,
    cardTitle: null,
    categoryIcon: 'cart',
    categoryIconColor: '#000000',
    categoryId: 'cat-food',
    categoryName: 'Food',
    createdAt: new Date('2027-04-10T00:00:00Z'),
    creditCardId: null,
    currency: 'BRL',
    date: '2027-04-12',
    description: 'Dinner',
    id: 'row-1',
    installmentCount: null,
    installmentNumber: null,
    installmentPlanId: null,
    local: null,
    occurrenceNumber: null,
    owner: OwnerType.USER,
    ownerId: 'user-id',
    paid: null,
    projected: false,
    recurrenceId: null,
    splitDescription: null,
    splitId: null,
    systemKey: null,
    transferDescription: null,
    transferId: null,
    type: TransactionType.EXPENSE,
    value: 1000,
    ...overrides,
  };
}

describe('buildShareTargets', () => {
  it('SHOULD make one TRANSACTION target per single row AND count income as negative', () => {
    const { targets } = buildShareTargets(
      [row({ id: 'a', value: 1000 }), row({ id: 'b', type: TransactionType.INCOME, value: 400 })],
      new Map(),
    );

    expect(targets.map((target) => [target.id, target.amountBrl])).toEqual([
      ['a', 1000],
      ['b', -400],
    ]);
  });

  it('SHOULD sum an installment plan into one target', () => {
    const { targets } = buildShareTargets(
      [
        row({ date: '2027-04-12', id: 'i1', installmentPlanId: 'plan', value: 140000 }),
        row({ date: '2027-05-12', id: 'i2', installmentPlanId: 'plan', value: 140000 }),
        row({ date: '2027-06-12', id: 'i3', installmentPlanId: 'plan', value: 140000 }),
      ],
      new Map(),
    );

    expect(targets).toEqual([
      expect.objectContaining({
        amountBrl: 420000,
        date: '2027-04-12',
        id: 'plan',
        kind: 'INSTALLMENT_PLAN',
        partCount: 3,
      }),
    ]);
  });

  it('SHOULD sum only the real occurrences of a series', () => {
    const { targets } = buildShareTargets(
      [
        row({ date: '2027-04-01', id: 'o1', recurrenceId: 'rec', value: 500 }),
        row({ date: '2027-05-01', id: 'o2', recurrenceId: 'rec', value: 500 }),
      ],
      new Map(),
    );

    expect(targets[0]).toEqual(
      expect.objectContaining({ amountBrl: 1000, date: '2027-05-01', kind: 'RECURRENCE' }),
    );
  });

  it('SHOULD offer a split whole (adjustment included) AND each part, never the adjustment as a part', () => {
    const { targets } = buildShareTargets(
      [
        row({ id: 'p1', splitDescription: 'Market', splitId: 'split', value: 18000 }),
        row({ id: 'p2', splitDescription: 'Market', splitId: 'split', value: 10500 }),
        row({
          id: 'adj',
          splitDescription: 'Market',
          splitId: 'split',
          systemKey: SystemCategoryKey.SPLIT_ADJUSTMENT,
          value: 500,
        }),
      ],
      new Map(),
    );

    expect(targets.map((target) => [target.kind, target.id, target.amountBrl])).toEqual([
      ['SPLIT', 'split', 29000],
      ['TRANSACTION', 'p1', 18000],
      ['TRANSACTION', 'p2', 10500],
    ]);
    expect(targets[1].parentSplitId).toBe('split');
  });

  it('SHOULD leave transfers and their fees out', () => {
    const { blocked, targets } = buildShareTargets(
      [
        row({ id: 'out', systemKey: SystemCategoryKey.TRANSFER_OUT, transferId: 't' }),
        row({ id: 'fee', systemKey: SystemCategoryKey.TRANSFER_FEE, transferId: 't' }),
      ],
      new Map(),
    );

    expect(targets).toEqual([]);
    expect(blocked).toEqual(['fee', 'out', 't']);
  });

  it('SHOULD mark a projected card purchase AND count it as zero', () => {
    const { targets } = buildShareTargets([row({ projected: true, value: 9000 })], new Map());

    expect(targets[0]).toEqual(expect.objectContaining({ amountBrl: 0, projected: true }));
  });

  it('SHOULD flag an estimated local-currency row', () => {
    const { targets } = buildShareTargets([row({ amountEstimated: true })], new Map());

    expect(targets[0].estimated).toBe(true);
  });

  it('SHOULD convert a foreign row with the rate of the day AND report one without a rate', () => {
    const { missingRate, targets } = buildShareTargets(
      [
        row({ currency: 'USD', date: '2027-04-13', id: 'usd', value: 1000 }),
        row({ currency: 'EUR', date: '2027-04-13', id: 'eur', value: 1000 }),
      ],
      new Map([['USD|2027-04-13', '5.00']]),
    );

    expect(targets.map((target) => [target.id, target.amountBrl])).toEqual([['usd', 5000]]);
    expect(missingRate).toEqual(['EUR|2027-04-13']);
  });
});
