import { Test } from '@nestjs/testing';

import { TripBudgetService } from '@api/travel/v1/trip-budget.service';
import { TripWalletValuationService } from '@api/travel/v1/trip-wallet-valuation.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetAllowedBudgetCategoriesUseCase } from '@finance/application/use-case/GetAllowedBudgetCategoriesUseCase';
import { GetCategoriesUseCase } from '@finance/application/use-case/GetCategoriesUseCase';
import { GetCategoryAncestorsUseCase } from '@finance/application/use-case/GetCategoryAncestorsUseCase';
import { GetPopularTripCategoriesUseCase } from '@finance/application/use-case/GetPopularTripCategoriesUseCase';
import { GetTripBudgetRowsUseCase } from '@finance/application/use-case/GetTripBudgetRowsUseCase';
import { AccountStatus } from '@finance/domain/enum';
import { GetFxRateForDateUseCase } from '@investment/application/use-case/GetFxRateForDateUseCase';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { DeleteTripBudgetUseCase } from '@travel/application/use-case/DeleteTripBudgetUseCase';
import { GetTripBudgetUseCase } from '@travel/application/use-case/GetTripBudgetUseCase';
import { PreviewTripSavingsMoveUseCase } from '@travel/application/use-case/PreviewTripSavingsMoveUseCase';
import { SetTripBudgetUseCase } from '@travel/application/use-case/SetTripBudgetUseCase';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { BudgetCategoryRefusal } from '@travel/domain/enum';

const spies = {
  allowed: jest.fn(),
  ancestors: jest.fn(),
  categories: jest.fn(),
  families: jest.fn(),
  fxRate: jest.fn(),
  fxRates: jest.fn(),
  get: jest.fn(),
  popular: jest.fn(),
  remove: jest.fn(),
  rows: jest.fn(),
  savingsMove: jest.fn(),
  set: jest.fn(),
};
const trip = tripFixture({ currency: 'EUR', endDate: '2027-04-26', id: 'trip-1' });
const budget = {
  lines: [
    { amount: 1000000, categoryId: 'transport', id: 'line-1', inDaily: false, position: 0 },
    { amount: 400000, categoryId: 'food', id: 'line-2', inDaily: true, position: 1 },
  ],
  otherAmount: 100000,
  otherInDaily: true,
  tripId: 'trip-1',
  updatedAt: new Date('2027-04-14T12:00:00Z'),
};
const sums = [
  { categoryId: 'flights', estimated: 0, planned: 0, spent: 300000, system: false },
  { categoryId: 'food', estimated: 20000, planned: 50000, spent: 100000, system: false },
  { categoryId: 'fee', estimated: 0, planned: 0, spent: 500, system: true },
  { categoryId: 'tours', estimated: 0, planned: 0, spent: 30000, system: false },
];
function lookup(id: string, extra = {}) {
  return { icon: 'x', iconColor: '#000000', id, name: id, status: AccountStatus.ACTIVE, ...extra };
}
let setup: TripBudgetService;

function provide(token: unknown, execute: jest.Mock) {
  return { provide: token as never, useValue: { execute } };
}

beforeEach(async () => {
  jest.resetAllMocks();
  spies.families.mockResolvedValue([{ archived: false, familyId: 'fam-1' }]);
  spies.savingsMove.mockResolvedValue({ sourcesRemoved: 2, transferUnlinked: true });
  spies.get.mockResolvedValue({ budget, readOnly: false, trip });
  spies.rows.mockResolvedValue({ approxMissing: 1, sums });
  spies.ancestors.mockResolvedValue(
    new Map([
      ['flights', 'transport'],
      ['food', null],
      ['tours', null],
      ['transport', null],
    ]),
  );
  spies.categories.mockResolvedValue([
    lookup('transport'),
    lookup('food', { status: AccountStatus.ARCHIVED }),
    lookup('flights'),
  ]);
  spies.fxRate.mockResolvedValue({ date: '2027-04-14', rate: '5.0000' });

  const module = await Test.createTestingModule({
    providers: [
      {
        provide: TripWalletValuationService,
        useValue: {
          accountIdsOf: jest.fn().mockResolvedValue([]),
          figures: jest.fn().mockResolvedValue(null),
          valuationOf: jest.fn().mockResolvedValue(undefined),
        },
      },
      TripBudgetService,
      provide(GetTripBudgetUseCase, spies.get),
      provide(SetTripBudgetUseCase, spies.set),
      provide(DeleteTripBudgetUseCase, spies.remove),
      provide(GetTripBudgetRowsUseCase, spies.rows),
      provide(GetCategoryAncestorsUseCase, spies.ancestors),
      provide(GetAllowedBudgetCategoriesUseCase, spies.allowed),
      provide(GetPopularTripCategoriesUseCase, spies.popular),
      provide(GetCategoriesUseCase, spies.categories),
      provide(GetFxRateForDateUseCase, spies.fxRate),
      provide(GetFxRatesOnOrBeforeUseCase, spies.fxRates),
      provide(GetUserFamilyAccessUseCase, spies.families),
      provide(PreviewTripSavingsMoveUseCase, spies.savingsMove),
    ],
  }).compile();

  setup = module.get(TripBudgetService);
});

describe('get', () => {
  it('SHOULD answer a null budget with no lookups WHEN the trip has none', async () => {
    spies.get.mockResolvedValue({ budget: null, readOnly: true, trip });

    await expect(setup.get('user-1', 'trip-1', '2027-04-14')).resolves.toEqual({
      budget: null,
      lookups: { categories: [] },
      readOnly: true,
    });
    expect(spies.rows).not.toHaveBeenCalled();
  });

  it('SHOULD match rows to the lines, count the rest in Others AND add the destination figure', async () => {
    const result = await setup.get('user-1', 'trip-1', '2027-04-14');
    const lines = result.budget?.lines ?? [];

    expect(lines[0]).toMatchObject({ childHint: ['flights'], spent: 300000, state: 'OK' });
    expect(lines[1]).toMatchObject({ estimated: 20000, planned: 50000, state: 'OK' });
    expect(result.budget?.other).toMatchObject({ spent: 30500, state: 'OK' });
    expect(result.budget?.total).toMatchObject({
      amount: 1500000,
      approxMissing: 1,
      destinationRemaining: { amount: expect.any(Number), currency: 'EUR', rateDate: '2027-04-14' },
    });
    expect(result.budget?.updatedAt).toBe('2027-04-14T12:00:00.000Z');
    expect(result.lookups.categories.map((item) => item.id).sort()).toEqual([
      'flights',
      'food',
      'transport',
    ]);
    expect(result.lookups.categories.find((item) => item.id === 'food')?.archived).toBe(true);
  });

  it('SHOULD carry the daily flags AND the amount per day of the trip (spec 147)', async () => {
    const result = await setup.get('user-1', 'trip-1', '2027-04-14');

    expect(result.budget?.lines.map((line) => line.inDaily)).toEqual([false, true]);
    expect(result.budget?.otherInDaily).toBe(true);
    // 15 trip days: (400000 + 100000) / 15 and 1500000 / 15, rounded down.
    expect(result.budget?.perDay).toEqual({ daily: 33333, days: 15, total: 100000 });
  });

  it('SHOULD never name a category the caller cannot read in a hint', async () => {
    spies.categories.mockResolvedValue([lookup('transport'), lookup('food')]);

    const result = await setup.get('user-1', 'trip-1', '2027-04-14');

    expect(result.budget?.lines[0].childHint).toEqual([]);
    expect(result.lookups.categories.map((item) => item.id)).not.toContain('flights');
  });

  it('SHOULD drop the destination figure WHEN the rate fails or nothing remains', async () => {
    spies.fxRate.mockRejectedValue(new Error('down'));

    const failed = await setup.get('user-1', 'trip-1', '2027-04-14');

    expect(failed.budget?.total.destinationRemaining).toBeUndefined();

    spies.fxRate.mockResolvedValue({ date: '2027-04-14', rate: '5.0000' });
    spies.get.mockResolvedValue({
      budget: { ...budget, otherAmount: null },
      readOnly: false,
      trip: { ...trip, currency: undefined },
    });

    expect(
      (await setup.get('user-1', 'trip-1')).budget?.total.destinationRemaining,
    ).toBeUndefined();
  });
});

describe('save / remove', () => {
  it('SHOULD check the categories against the trip owner AND return the new budget', async () => {
    spies.allowed.mockResolvedValue({
      allowed: ['food'],
      refused: [{ categoryId: 'old', reason: 'ARCHIVED' }],
    });
    spies.set.mockResolvedValue({ budget, created: true, trip });

    await setup.save('user-1', 'trip-1', {
      lines: [
        { amount: 1, categoryId: 'food', inDaily: true },
        { amount: 2, categoryId: 'old', inDaily: false },
      ],
      otherAmount: null,
      otherInDaily: true,
    });

    expect(spies.allowed).toHaveBeenCalledWith({
      categoryIds: ['food', 'old'],
      owner: trip.owner,
      ownerId: trip.ownerId,
    });
    expect(spies.set).toHaveBeenCalledWith(
      expect.objectContaining({
        allowed: {
          allowed: ['food'],
          refused: [{ categoryId: 'old', reason: BudgetCategoryRefusal.ARCHIVED }],
        },
        otherAmount: null,
      }),
    );
  });

  it('SHOULD delete through the use case with the caller owners', async () => {
    await setup.remove('user-1', 'trip-1');

    expect(spies.remove).toHaveBeenCalledWith({
      accessibleOwners: [
        { owner: OwnerType.USER, ownerId: 'user-1' },
        { archived: false, owner: OwnerType.FAMILY, ownerId: 'fam-1' },
      ],
      id: 'trip-1',
    });
  });
});

describe('suggestions', () => {
  it('SHOULD list the categories spent without a line, then the ones of past trips, only the allowed', async () => {
    spies.popular.mockResolvedValue(['hotels', 'food', 'tours', 'bus']);
    spies.allowed.mockResolvedValue({ allowed: ['tours', 'hotels', 'bus'], refused: [] });
    spies.categories.mockResolvedValue([lookup('tours'), lookup('hotels'), lookup('bus')]);

    const result = await setup.suggestions('user-1', 'trip-1');

    expect(result.usedInTrip).toEqual(['tours']);
    expect(result.pastTrips).toEqual(['hotels', 'bus']);
    expect(spies.allowed).toHaveBeenCalledWith(
      expect.objectContaining({ categoryIds: ['flights', 'tours', 'hotels', 'bus'] }),
    );
  });
});

describe('move', () => {
  it('SHOULD count the lines the family cannot serve AND keep archived ones', async () => {
    spies.allowed.mockResolvedValue({
      allowed: ['transport'],
      refused: [{ categoryId: 'food', reason: 'ARCHIVED' }],
    });

    await expect(setup.movePreview('user-1', 'trip-1', 'fam-1')).resolves.toEqual({
      budgetLinesRemoved: 0,
      savingsSourcesRemoved: 2,
      savingsTransferUnlinked: true,
    });

    spies.allowed.mockResolvedValue({
      allowed: [],
      refused: [
        { categoryId: 'transport', reason: 'NOT_READABLE' },
        { categoryId: 'food', reason: 'NOT_READABLE' },
      ],
    });

    await expect(setup.movePreview('user-1', 'trip-1', 'fam-1')).resolves.toEqual({
      budgetLinesRemoved: 2,
      savingsSourcesRemoved: 2,
      savingsTransferUnlinked: true,
    });
    await expect(setup.keptCategoriesForMove([], 'trip-1', 'fam-1')).resolves.toEqual([]);
  });
});

describe('expenseFilter', () => {
  it('SHOULD give a line the categories that match it AND Others the ones outside every line', async () => {
    await expect(setup.expenseFilter('user-1', 'trip-1', 'line-1')).resolves.toEqual({
      categoryIds: ['flights'],
    });
    await expect(setup.expenseFilter('user-1', 'trip-1', 'OTHER')).resolves.toEqual({
      excludeCategoryIds: ['flights', 'food'],
    });
    await expect(setup.expenseFilter('user-1', 'trip-1', 'missing')).resolves.toEqual({
      categoryIds: [],
    });
  });
  describe('idea guard (spec 164 FR 22)', () => {
    const idea = tripFixture({ endDate: undefined, startDate: undefined, status: 'IDEA' as never });

    it('SHOULD refuse budget, suggestion, move preview AND expense filter of an idea with 422 TRIP_IS_IDEA', async () => {
      spies.get.mockResolvedValue({ budget: null, readOnly: false, trip: idea });

      await expect(setup.get('user-1', 'trip-1')).rejects.toMatchObject({
        response: { code: 'TRIP_IS_IDEA' },
        status: 422,
      });
      await expect(setup.suggestions('user-1', 'trip-1')).rejects.toMatchObject({
        response: { code: 'TRIP_IS_IDEA' },
        status: 422,
      });
      await expect(setup.movePreview('user-1', 'trip-1', 'fam-1')).rejects.toMatchObject({
        response: { code: 'TRIP_IS_IDEA' },
        status: 422,
      });
      await expect(setup.expenseFilter('user-1', 'trip-1', 'line-1')).rejects.toMatchObject({
        response: { code: 'TRIP_IS_IDEA' },
        status: 422,
      });
      await expect(
        setup.save('user-1', 'trip-1', { lines: [], otherAmount: null, otherInDaily: true }),
      ).rejects.toMatchObject({
        response: { code: 'TRIP_IS_IDEA' },
        status: 422,
      });
      expect(spies.rows).not.toHaveBeenCalled();
    });

    it('SHOULD still count the categories a move to a family keeps for an idea', async () => {
      spies.get.mockResolvedValue({ budget, readOnly: false, trip: idea });
      spies.allowed.mockResolvedValue({ allowed: ['transport', 'food'], refused: [] });

      await expect(setup.keptCategoriesForMove([], 'trip-1', 'fam-1')).resolves.toEqual([
        'transport',
        'food',
      ]);
    });
  });
});
