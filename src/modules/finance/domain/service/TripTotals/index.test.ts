import { TripRow } from '@finance/domain/entity/TripLink';
import { SystemCategoryKey, TransactionType } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { computeApproxTotals, computeTripTotals, fxNeedsOf, isOutsideTotal } from './index';

function row(overrides: Partial<TripRow>): TripRow {
  return {
    accountId: null,
    accountName: null,
    amountEstimated: false,
    bookingId: null,
    cardTitle: null,
    categoryIcon: 'cart',
    categoryIconColor: '#112233',
    categoryId: 'cat-1',
    categoryName: 'Food',
    createdAt: new Date('2027-01-01T00:00:00Z'),
    creditCardId: null,
    currency: 'BRL',
    date: '2027-03-10',
    description: 'Dinner',
    id: 'row-1',
    installmentCount: null,
    installmentNumber: null,
    installmentPlanId: null,
    local: null,
    occurrenceNumber: null,
    owner: OwnerType.USER,
    ownerId: 'user-1',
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

describe('computeApproxTotals (spec 145 rule 21)', () => {
  const rates: Record<string, string> = { 'EUR|2027-03-10': '6.1234', 'USD|2027-03-11': '5.5' };
  function rateOf(currency: string, date: string): null | string {
    return rates[`${currency}|${date}`] ?? null;
  }

  it('SHOULD add BRL rows by value and foreign rows by value × rate of their day', () => {
    const totals = computeApproxTotals(
      [
        row({ value: 10000 }),
        row({ currency: 'EUR', id: 'r2', value: 3850 }),
        row({ currency: 'USD', date: '2027-03-11', id: 'r3', value: 1000 }),
      ],
      rateOf,
    );

    expect(totals).toEqual({
      approxBrl: 10000 + 23575 + 5500,
      approxMissing: 0,
      estimatedBrl: 0,
      estimatedCount: 0,
    });
  });

  it('SHOULD leave out and count the foreign rows without a rate', () => {
    const totals = computeApproxTotals(
      [row({ value: 1000 }), row({ currency: 'GBP', id: 'r2', value: 500 })],
      rateOf,
    );

    expect(totals).toMatchObject({ approxBrl: 1000, approxMissing: 1 });
  });

  it('SHOULD subtract incomes, skip projected rows and transfer sides', () => {
    const totals = computeApproxTotals(
      [
        row({ value: 1000 }),
        row({ id: 'r2', type: TransactionType.INCOME, value: 300 }),
        row({ id: 'r3', projected: true, value: 999 }),
        row({ id: 'r4', systemKey: SystemCategoryKey.TRANSFER_OUT, value: 888 }),
      ],
      rateOf,
    );

    expect(totals.approxBrl).toBe(700);
  });

  it('SHOULD sum the estimated rows and count them', () => {
    const local = {
      fxRate: '6.123400',
      fxRateSource: 'AWESOMEAPI' as const,
      originalAmount: 3850,
      originalCurrency: 'EUR',
    };
    const totals = computeApproxTotals(
      [
        row({ amountEstimated: true, local, value: 23575 }),
        row({ amountEstimated: true, id: 'r2', local, value: 1000 }),
        row({ id: 'r3', value: 500 }),
      ],
      rateOf,
    );

    expect(totals).toMatchObject({ approxBrl: 25075, estimatedBrl: 24575, estimatedCount: 2 });
  });

  it('SHOULD prefer the own rate of a row over the stored history', () => {
    const own = {
      fxRate: '7.000000',
      fxRateSource: 'MANUAL' as const,
      originalAmount: 1,
      originalCurrency: 'EUR',
    };

    expect(
      computeApproxTotals([row({ currency: 'EUR', local: own, value: 1000 })], rateOf).approxBrl,
    ).toBe(7000);
  });

  describe('wallet valuation (spec 162)', () => {
    const valuation = { purchaseTransferIds: ['tr-buy'], walletRates: { 'wallet-1': '5.593333' } };

    it('SHOULD count a row on a wallet at its average, not at the rate of the day (USD 50 = R$ 279.67)', () => {
      const walletRow = row({ accountId: 'wallet-1', currency: 'USD', value: 5000 });
      const totals = computeApproxTotals([walletRow], () => '5.710000', valuation);

      expect(totals.approxBrl).toBe(27967);
      expect(computeApproxTotals([walletRow], () => '5.710000').approxBrl).toBe(28550);
    });

    it('SHOULD keep the rate of the day for an account that is not a wallet', () => {
      const other = row({ accountId: 'acc-9', currency: 'USD', value: 5000 });

      expect(computeApproxTotals([other], () => '5.710000', valuation).approxBrl).toBe(28550);
    });

    it('SHOULD leave the fee row of a purchase out of the totals AND keep other fee rows', () => {
      const fee = row({
        id: 'fee',
        systemKey: SystemCategoryKey.TRANSFER_FEE,
        transferId: 'tr-buy',
        value: 3000,
      });
      const otherFee = row({
        id: 'fee2',
        systemKey: SystemCategoryKey.TRANSFER_FEE,
        transferId: 'tr-x',
        value: 500,
      });

      expect(isOutsideTotal(fee, valuation)).toBe(true);
      expect(isOutsideTotal(fee)).toBe(false);
      expect(isOutsideTotal(otherFee, valuation)).toBe(false);
      expect(computeTripTotals([fee, otherFee], null, [], valuation)).toEqual([
        { currency: 'BRL', planned: 0, spent: 500 },
      ]);
      expect(computeApproxTotals([fee, otherFee], rateOf, valuation).approxBrl).toBe(500);
    });

    it('SHOULD not ask for the rate of the day of a wallet row', () => {
      const walletRow = row({ accountId: 'wallet-1', currency: 'USD', value: 5000 });

      expect(fxNeedsOf([walletRow], valuation)).toEqual([]);
      expect(fxNeedsOf([walletRow])).toHaveLength(1);
    });
  });

  it('fxNeedsOf SHOULD list each foreign (currency, date) once and ignore BRL, projected and transfers', () => {
    expect(
      fxNeedsOf([
        row({ currency: 'EUR', id: 'a', value: 1 }),
        row({ currency: 'EUR', id: 'b', value: 2 }),
        row({ currency: 'EUR', date: '2027-03-12', id: 'c', value: 3 }),
        row({ id: 'd', value: 4 }),
        row({ currency: 'EUR', id: 'e', projected: true, value: 5 }),
        row({ currency: 'EUR', id: 'f', systemKey: SystemCategoryKey.TRANSFER_IN, value: 6 }),
      ]),
    ).toEqual([
      { currency: 'EUR', date: '2027-03-10' },
      { currency: 'EUR', date: '2027-03-12' },
    ]);
  });
});
