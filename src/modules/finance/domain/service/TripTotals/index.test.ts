import { TripRow } from '@finance/domain/entity/TripLink';
import { SystemCategoryKey, TransactionType } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { computeTripTotals, isOutsideTotal } from './index';

function row(overrides: Partial<TripRow>): TripRow {
  return {
    accountName: null,
    cardTitle: null,
    categoryIcon: 'cart',
    categoryIconColor: '#112233',
    categoryId: 'cat-1',
    categoryName: 'Food',
    createdAt: new Date('2027-01-01T00:00:00Z'),
    currency: 'BRL',
    date: '2027-03-10',
    description: 'Dinner',
    id: 'row-1',
    installmentCount: null,
    installmentNumber: null,
    installmentPlanId: null,
    occurrenceNumber: null,
    owner: OwnerType.USER,
    ownerId: 'user-1',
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

describe('computeTripTotals (spec 144 rule 17)', () => {
  it('SHOULD subtract the incomes from the expenses per currency', () => {
    const totals = computeTripTotals(
      [
        row({ value: 1000 }),
        row({ id: 'r2', type: TransactionType.INCOME, value: 300 }),
        row({ currency: 'EUR', id: 'r3', value: 500 }),
      ],
      'EUR',
    );

    expect(totals).toEqual([
      { currency: 'BRL', planned: 0, spent: 700 },
      { currency: 'EUR', planned: 0, spent: 500 },
    ]);
  });

  it('SHOULD leave the transfer sides out of the total AND keep the fee and the adjustment in', () => {
    const totals = computeTripTotals(
      [
        row({ systemKey: SystemCategoryKey.TRANSFER_OUT, value: 360000 }),
        row({ id: 'in', systemKey: SystemCategoryKey.TRANSFER_IN, type: TransactionType.INCOME }),
        row({ id: 'fee', systemKey: SystemCategoryKey.TRANSFER_FEE, value: 900 }),
        row({ id: 'adj', systemKey: SystemCategoryKey.SPLIT_ADJUSTMENT, value: -100 }),
      ],
      null,
    );

    expect(totals).toEqual([{ currency: 'BRL', planned: 0, spent: 800 }]);
    expect(isOutsideTotal({ systemKey: SystemCategoryKey.TRANSFER_OUT })).toBe(true);
    expect(isOutsideTotal({ systemKey: SystemCategoryKey.TRANSFER_FEE })).toBe(false);
  });

  it('SHOULD count a projected row as planned only AND add the extra planned amounts', () => {
    const totals = computeTripTotals([row({ projected: true, value: 2000 })], null, [
      { currency: 'BRL', value: 500 },
      { currency: 'USD', value: 100 },
    ]);

    expect(totals).toEqual([
      { currency: 'BRL', planned: 2500, spent: 0 },
      { currency: 'USD', planned: 100, spent: 0 },
    ]);
  });

  it('SHOULD order BRL first, then the trip currency, then the others', () => {
    const totals = computeTripTotals(
      [
        row({ currency: 'USD', id: 'a' }),
        row({ currency: 'EUR', id: 'b' }),
        row({ currency: 'BRL', id: 'c' }),
        row({ currency: 'GBP', id: 'd' }),
      ],
      'EUR',
    );

    expect(totals.map((tile) => tile.currency)).toEqual(['BRL', 'EUR', 'GBP', 'USD']);
  });

  it('SHOULD return no tile for a trip without rows', () => {
    expect(computeTripTotals([], null)).toEqual([]);
  });
});
