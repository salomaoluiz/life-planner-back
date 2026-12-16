import {
  averageCost,
  countDifference,
  diffBp,
  exchangeResult,
  heldValue,
  leftover,
  planProgress,
  purchaseRate,
  tripAverage,
} from '@travel/domain/service/TripWalletMath';

const USD = 100;

describe('TripWalletMath', () => {
  describe('averageCost', () => {
    it('is null without purchases and without opening balance', () => {
      expect(averageCost({ opening: null, purchases: [] }, USD)).toBeNull();
    });

    it('uses the opening rate when there are no purchases', () => {
      expect(averageCost({ opening: { amount: 10000, rate: '5.40' }, purchases: [] }, USD)).toBe(
        '5.400000',
      );
    });

    it('weights the purchases (USD 500 for R$ 2,810 = 5.62)', () => {
      const wallet = { opening: null, purchases: [{ brl: 281000, foreign: 50000 }] };

      expect(averageCost(wallet, USD)).toBe('5.620000');
    });

    it('averages two purchases to 5.593333', () => {
      const wallet = {
        opening: null,
        purchases: [
          { brl: 281000, foreign: 50000 },
          { brl: 222400, foreign: 40000 },
        ],
      };

      expect(averageCost(wallet, USD)).toBe('5.593333');
    });

    it('includes the opening balance at the opening rate', () => {
      const wallet = {
        opening: { amount: 10000, rate: '5.40' },
        purchases: [{ brl: 281000, foreign: 50000 }],
      };

      // (100 × 5.40 + 2810) / 600 = 5.5833...
      expect(averageCost(wallet, USD)).toBe('5.583333');
    });

    it('ignores a purchase that received nothing (waiting for the amount)', () => {
      const wallet = { opening: null, purchases: [{ brl: 281000, foreign: 0 }] };

      expect(averageCost(wallet, USD)).toBeNull();
    });

    it('works with currencies without decimals (JPY factor 1)', () => {
      const wallet = { opening: null, purchases: [{ brl: 30000, foreign: 10000 }] };

      expect(averageCost(wallet, 1)).toBe('0.030000');
    });
  });

  describe('tripAverage', () => {
    it('combines every wallet', () => {
      const wallets = [
        { opening: null, purchases: [{ brl: 281000, foreign: 50000 }] },
        { opening: null, purchases: [{ brl: 222400, foreign: 40000 }] },
      ];

      expect(tripAverage(wallets, USD)).toBe('5.593333');
    });

    it('is null without wallets', () => {
      expect(tripAverage([], USD)).toBeNull();
    });
  });

  describe('purchaseRate', () => {
    it('is (paid + fee) / received', () => {
      expect(purchaseRate(278000, 3000, 50000, USD)).toBe('5.620000');
    });

    it('is null when nothing was received', () => {
      expect(purchaseRate(278000, 3000, 0, USD)).toBeNull();
    });
  });

  describe('diffBp', () => {
    it('is negative when the average is below today (2.1% below)', () => {
      expect(diffBp('5.593333', '5.710000')).toBe(-204);
    });

    it('is null when a rate is missing', () => {
      expect(diffBp(null, '5.71')).toBeNull();
      expect(diffBp('5.59', null)).toBeNull();
    });
  });

  describe('planProgress', () => {
    const base = { factor: USD, plan: 150000, startDate: '2027-05-10', today: '2026-12-15' };

    it('left 600, 5 months, 120 per month', () => {
      expect(planProgress({ ...base, bought: 90000 })).toEqual({
        bought: 90000,
        finished: false,
        left: 60000,
        monthsLeft: 5,
        perMonth: 12000,
        target: 150000,
      });
    });

    it('rounds the monthly amount up to a whole unit', () => {
      expect(planProgress({ ...base, bought: 89000 }).perMonth).toBe(12200);
    });

    it('is 1 month in the month before the start and in the start month', () => {
      expect(planProgress({ ...base, bought: 0, today: '2027-04-30' }).monthsLeft).toBe(1);
      expect(planProgress({ ...base, bought: 0, today: '2027-05-01' }).monthsLeft).toBe(1);
    });

    it('never goes below zero when bought passes the plan', () => {
      const result = planProgress({ ...base, bought: 200000 });

      expect(result.left).toBe(0);
      expect(result.perMonth).toBe(0);
    });

    it('is finished from the start date', () => {
      expect(planProgress({ ...base, bought: 90000, today: '2027-05-10' }).finished).toBe(true);
    });
  });

  describe('countDifference', () => {
    it('is balance minus counted', () => {
      expect(countDifference(21000, 17500)).toEqual({ aboveBalance: false, difference: 3500 });
    });

    it('is zero when equal', () => {
      expect(countDifference(21000, 21000)).toEqual({ aboveBalance: false, difference: 0 });
    });

    it('flags a count above the balance', () => {
      expect(countDifference(21000, 30000)).toEqual({ aboveBalance: true, difference: -9000 });
    });
  });

  describe('leftover', () => {
    const wallets = [{ average: '5.593333', balance: 12000 }];

    it('is null before the end date', () => {
      expect(leftover(wallets, '2027-05-20', '2027-05-25', USD)).toBeNull();
    });

    it('sums balances and values them at the average (USD 120 ≈ R$ 671)', () => {
      expect(leftover(wallets, '2027-05-25', '2027-05-25', USD)).toEqual({
        amount: 12000,
        brl: 67120,
      });
    });

    it('counts a wallet without average as zero reais', () => {
      expect(leftover([{ average: null, balance: 500 }], '2027-06-01', '2027-05-25', USD)).toEqual({
        amount: 500,
        brl: 0,
      });
    });
  });

  describe('heldValue', () => {
    it('values the balances at each average and counts a wallet without average as zero reais', () => {
      expect(
        heldValue(
          [
            { average: '5.593333', balance: 90000 },
            { average: null, balance: 500 },
          ],
          USD,
        ),
      ).toEqual({ amount: 90500, brl: 503400 });
    });
  });

  describe('exchangeResult', () => {
    it('is received minus fee minus the foreign amount at the average (-R$ 41)', () => {
      const exchanges = [{ brlReceived: 63000, fee: 0, foreign: 12000, walletAccountId: 'a1' }];

      expect(exchangeResult(exchanges, { a1: '5.593333' }, USD)).toEqual({
        brl: -4120,
        exchanges: 1,
      });
    });

    it('skips a wallet with no average', () => {
      const exchanges = [{ brlReceived: 63000, fee: 0, foreign: 12000, walletAccountId: 'a2' }];

      expect(exchangeResult(exchanges, {}, USD)).toEqual({ brl: 0, exchanges: 0 });
    });
  });
});
