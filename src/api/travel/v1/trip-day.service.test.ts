import { Test } from '@nestjs/testing';

import { TripBudgetService } from '@api/travel/v1/trip-budget.service';
import { TripDayService } from '@api/travel/v1/trip-day.service';
import { TripWalletValuationService } from '@api/travel/v1/trip-wallet-valuation.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { FindTripRowsUseCase } from '@finance/application/use-case/FindTripRowsUseCase';
import { GetCategoryAncestorsUseCase } from '@finance/application/use-case/GetCategoryAncestorsUseCase';
import { GetTripBudgetRowsUseCase } from '@finance/application/use-case/GetTripBudgetRowsUseCase';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { GetTripBudgetUseCase } from '@travel/application/use-case/GetTripBudgetUseCase';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { TripStatus } from '@travel/domain/enum';

const spies = {
  ancestors: jest.fn(),
  budget: jest.fn(),
  destination: jest.fn(),
  families: jest.fn(),
  fxRates: jest.fn(),
  lookups: jest.fn(),
  rows: jest.fn(),
  tripRows: jest.fn(),
};
const trip = tripFixture({
  endDate: '2027-04-26',
  id: 'trip-1',
  startDate: '2027-04-12',
  status: TripStatus.IN_PROGRESS,
});
const budget = {
  lines: [
    { amount: 1000000, categoryId: 'food', id: 'line-1', inDaily: true, position: 0 },
    { amount: 500000, categoryId: 'hotel', id: 'line-2', inDaily: false, position: 1 },
  ],
  otherAmount: null,
  otherInDaily: true,
  tripId: 'trip-1',
  updatedAt: new Date('2027-04-14T12:00:00Z'),
};
const query = { summary: false, today: '2027-04-14' };
let setup: TripDayService;

function provide(token: unknown, execute: jest.Mock) {
  return { provide: token as never, useValue: { execute } };
}

beforeEach(async () => {
  jest.resetAllMocks();
  spies.families.mockResolvedValue([]);
  spies.budget.mockResolvedValue({ budget, readOnly: false, trip });
  spies.rows.mockResolvedValue({
    approxMissing: 0,
    dated: [
      { categoryId: 'food', date: '2027-04-12', spent: 187000, system: false },
      { categoryId: 'food', date: '2027-04-14', spent: 30540, system: false },
      { categoryId: 'hotel', date: '2027-04-14', spent: 40000, system: false },
    ],
    sums: [],
  });
  spies.ancestors.mockResolvedValue(new Map());
  spies.tripRows.mockResolvedValue({
    categories: [{ color: '#000', icon: 'x', id: 'food', name: 'Food' }],
    count: 7,
    items: Array.from({ length: 7 }, (_, index) => ({
      canOpen: true,
      canRemove: true,
      categoryId: 'food',
      currency: 'BRL',
      date: '2027-04-14',
      description: `row ${index}`,
      groupId: `g${index}`,
      groupType: 'SINGLE',
      id: `r${index}`,
      kind: 'EXPENSE',
      value: 100,
    })),
    nextCursor: null,
  });
  spies.lookups.mockResolvedValue([
    { archived: false, color: '#111', icon: 'bed', id: 'hotel', name: 'Hotel' },
  ]);
  spies.destination.mockResolvedValue({
    amount: 5226,
    currency: 'EUR',
    rate: '6.1234',
    rateDate: '2027-04-14',
  });

  const module = await Test.createTestingModule({
    providers: [
      {
        provide: TripWalletValuationService,
        useValue: {
          accountIdsOf: jest.fn().mockResolvedValue([]),
          figures: walletFigures,
          valuationOf: jest.fn().mockResolvedValue(undefined),
        },
      },
      TripDayService,
      provide(GetTripBudgetUseCase, spies.budget),
      provide(GetTripBudgetRowsUseCase, spies.rows),
      provide(GetCategoryAncestorsUseCase, spies.ancestors),
      provide(FindTripRowsUseCase, spies.tripRows),
      provide(GetFxRatesOnOrBeforeUseCase, spies.fxRates),
      provide(GetUserFamilyAccessUseCase, spies.families),
      {
        provide: TripBudgetService,
        useValue: { destinationRemaining: spies.destination, lookups: spies.lookups },
      },
    ],
  }).compile();

  setup = module.get(TripDayService);
});

const walletFigures = jest.fn().mockResolvedValue(null);

describe('get', () => {
  it('SHOULD answer available false WITHOUT reading the finance rows WHEN the trip is not in progress', async () => {
    spies.budget.mockResolvedValue({
      budget,
      readOnly: false,
      trip: { ...trip, status: TripStatus.PLANNING },
    });

    await expect(setup.get('user-1', 'trip-1', query)).resolves.toEqual({
      available: false,
      reason: 'NOT_IN_PROGRESS',
    });
    expect(spies.rows).not.toHaveBeenCalled();
  });

  it('SHOULD compose the allowance, the outside-daily line, the strip AND at most 5 rows of today', async () => {
    const result = await setup.get('user-1', 'trip-1', query);

    expect(spies.rows).toHaveBeenCalledWith(expect.objectContaining({ byDate: true }));
    expect(spies.tripRows).toHaveBeenCalledWith(expect.objectContaining({ date: '2027-04-14' }));
    expect(result).toMatchObject({
      allowance: { amount: 62538, leftToday: 31998, spentToday: 30540 },
      available: true,
      dayNumber: 3,
      daysLeft: 13,
      outsideDaily: { categoryIds: ['hotel'], spentToday: 40000 },
      state: 'OK',
      today: { count: 7 },
      totalDays: 15,
    });
    expect(result.today?.rows).toHaveLength(5);
    expect(result.days).toHaveLength(3);
    expect(result.lookups?.categories.map((item) => item.id).sort()).toEqual(['food', 'hotel']);
  });

  it('SHOULD list the wallets of the trip with their balance and value at the average cost (spec 162)', async () => {
    walletFigures.mockResolvedValueOnce({
      accounts: new Map([['w1', { name: 'Dollars' }]]),
      averages: { w1: '5.593333' },
      balances: { w1: 50000 },
      factor: 100,
      marks: new Map([['w1', {}]]),
      valuation: { purchaseTransferIds: [], walletRates: { w1: '5.593333' } },
    });

    const result = await setup.get('user-1', 'trip-1', query);

    expect(result.wallets).toEqual([
      { accountId: 'w1', approxBrl: 279667, balance: 50000, name: 'Dollars' },
    ]);
    expect(spies.rows).toHaveBeenCalledWith(
      expect.objectContaining({
        wallet: expect.objectContaining({ walletRates: { w1: '5.593333' } }),
      }),
    );

    walletFigures.mockResolvedValueOnce({ marks: new Map() });
    expect(await setup.get('user-1', 'trip-1', query)).not.toHaveProperty('wallets');
  });

  it('SHOULD leave the rows, the strip AND the lookups out WHEN summary is asked', async () => {
    const result = await setup.get('user-1', 'trip-1', { ...query, summary: true });

    expect(spies.tripRows).not.toHaveBeenCalled();
    expect(result.allowance?.amount).toBe(62538);
    expect(result).not.toHaveProperty('today');
    expect(result).not.toHaveProperty('days');
    expect(result).not.toHaveProperty('lookups');
    expect(result).not.toHaveProperty('outsideDaily');
  });

  it('SHOULD keep the answer WHEN the destination rate cannot be fetched', async () => {
    spies.destination.mockResolvedValue(undefined);

    const result = await setup.get('user-1', 'trip-1', query);

    expect(result.allowance).not.toHaveProperty('destination');
    expect(result.available).toBe(true);
  });

  it('SHOULD convert the excess WHEN the day is over', async () => {
    spies.rows.mockResolvedValue({
      approxMissing: 0,
      dated: [{ categoryId: 'food', date: '2027-04-14', spent: 90000, system: false }],
      sums: [],
    });

    const result = await setup.get('user-1', 'trip-1', query);

    expect(result.state).toBe('OVER');
    expect(spies.destination).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(Number),
      '2027-04-14',
      'user-1',
    );
    expect(spies.destination.mock.calls[0][1]).toBeGreaterThan(0);
  });

  it('SHOULD answer the fallback WHEN the trip has no budget', async () => {
    spies.budget.mockResolvedValue({ budget: null, readOnly: false, trip });

    const result = await setup.get('user-1', 'trip-1', query);

    expect(result).toMatchObject({
      allowance: null,
      fallback: { spentToday: 70540 },
      state: 'NO_DAILY',
    });
  });
  describe('idea guard (spec 164 FR 22)', () => {
    it('SHOULD refuse the day panel of an idea with 422 TRIP_IS_IDEA', async () => {
      spies.budget.mockResolvedValue({
        budget: null,
        readOnly: false,
        trip: tripFixture({ endDate: undefined, startDate: undefined, status: TripStatus.IDEA }),
      });

      await expect(setup.get('user-1', 'trip-1', query)).rejects.toMatchObject({
        response: { code: 'TRIP_IS_IDEA' },
        status: 422,
      });
      expect(spies.rows).not.toHaveBeenCalled();
    });
  });
});
