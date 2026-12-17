import { Test } from '@nestjs/testing';

import { TripBudgetService } from '@api/travel/v1/trip-budget.service';
import { TripReportService } from '@api/travel/v1/trip-report.service';
import { TripWalletValuationService } from '@api/travel/v1/trip-wallet-valuation.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetCategoryAncestorsUseCase } from '@finance/application/use-case/GetCategoryAncestorsUseCase';
import { GetTripBudgetRowsUseCase } from '@finance/application/use-case/GetTripBudgetRowsUseCase';
import { GetTripIofPaidUseCase } from '@finance/application/use-case/GetTripIofPaidUseCase';
import { GetTripsDetailRowsUseCase } from '@finance/application/use-case/GetTripsDetailRowsUseCase';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { CompareTripsUseCase } from '@travel/application/use-case/CompareTripsUseCase';
import { GetTripBudgetUseCase } from '@travel/application/use-case/GetTripBudgetUseCase';
import { ListCompareCandidatesUseCase } from '@travel/application/use-case/ListCompareCandidatesUseCase';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { TripStatus } from '@travel/domain/enum';

const spies = {
  ancestors: jest.fn(),
  budget: jest.fn(),
  candidates: jest.fn(),
  compare: jest.fn(),
  detail: jest.fn(),
  families: jest.fn(),
  fxRates: jest.fn(),
  iof: jest.fn(),
  lookups: jest.fn(),
  rows: jest.fn(),
};
const trip = tripFixture({
  endDate: '2027-04-26',
  id: 'trip-1',
  name: 'Portugal',
  startDate: '2027-04-12',
  status: TripStatus.DONE,
});
function detailRow(overrides: Record<string, unknown> = {}) {
  return {
    brl: 1000,
    categoryId: 'air',
    currency: 'BRL',
    date: '2027-04-13',
    original: 1000,
    owner: OwnerType.USER,
    ownerId: 'user-1',
    system: false,
    ...overrides,
  };
}
let setup: TripReportService;

function provide(token: unknown, execute: jest.Mock) {
  return { provide: token as never, useValue: { execute } };
}

beforeEach(async () => {
  jest.resetAllMocks();
  spies.families.mockResolvedValue([{ archived: false, familyId: 'fam-1' }]);
  spies.iof.mockResolvedValue(3500);
  spies.budget.mockResolvedValue({ budget: null, readOnly: false, trip });
  spies.rows.mockResolvedValue({
    approxMissing: 1,
    detail: [
      detailRow({ brl: 3000, categoryId: 'air' }),
      detailRow({ brl: 1000, categoryId: 'local', owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    ],
    sums: [
      { categoryId: 'air', estimated: 500, planned: 0, spent: 3000, system: false },
      { categoryId: 'local', estimated: 0, planned: 700, spent: 1000, system: false },
    ],
  });
  spies.ancestors.mockResolvedValue(
    new Map([
      ['air', 'transport'],
      ['local', 'transport'],
      ['transport', null],
    ]),
  );
  spies.lookups.mockResolvedValue([
    { archived: false, color: '#111', icon: 'plane', id: 'transport', name: 'Transport' },
  ]);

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
      TripReportService,
      provide(GetTripBudgetUseCase, spies.budget),
      provide(CompareTripsUseCase, spies.compare),
      provide(ListCompareCandidatesUseCase, spies.candidates),
      provide(GetTripBudgetRowsUseCase, spies.rows),
      provide(GetTripsDetailRowsUseCase, spies.detail),
      provide(GetCategoryAncestorsUseCase, spies.ancestors),
      provide(GetFxRatesOnOrBeforeUseCase, spies.fxRates),
      provide(GetUserFamilyAccessUseCase, spies.families),
      { provide: TripBudgetService, useValue: { lookups: spies.lookups } },
      provide(GetTripIofPaidUseCase, spies.iof),
    ],
  }).compile();

  setup = module.get(TripReportService);
});

describe('report', () => {
  it('SHOULD build the summary, the root category, the planned and the missing-rate figures', async () => {
    const result = await setup.report('user-1', 'trip-1', { today: '2027-05-01' });

    expect(result.summary).toMatchObject({
      approxMissing: 1,
      days: 15,
      estimated: 500,
      plannedStillToCome: 700,
      total: 4000,
    });
    expect(result.categories[0]).toMatchObject({ amount: 4000, categoryId: 'transport' });
    expect(result.payers.map((payer) => payer.kind)).toEqual(['FAMILY', 'USER']);
    expect(result.budget).toBeNull();
    expect(result.lookups.categories).toEqual([
      { color: '#111', icon: 'plane', id: 'transport', name: 'Transport', parentId: null },
    ]);
    expect(spies.rows).toHaveBeenCalledWith(expect.objectContaining({ detail: true }));
  });

  it('SHOULD give planned × actual per line and Others on the actual amount only', async () => {
    spies.budget.mockResolvedValue({
      budget: {
        lines: [{ amount: 3500, categoryId: 'air', id: 'line-1', inDaily: true, position: 0 }],
        otherAmount: 500,
        otherInDaily: true,
        tripId: 'trip-1',
        updatedAt: new Date(),
      },
      readOnly: false,
      trip,
    });

    const { budget } = await setup.report('user-1', 'trip-1', { today: '2027-05-01' });

    expect(budget).toMatchObject({
      lines: [
        { actual: 3000, budgeted: 3500, categoryId: 'air', difference: -500, state: 'WARNING' },
      ],
      other: { actual: 1000, budgeted: 500, difference: 500, state: 'OVER' },
      total: 4000,
      usedBp: 10000,
    });
  });

  it('SHOULD mark Others as having no budget WHEN no amount was set', async () => {
    spies.budget.mockResolvedValue({
      budget: {
        lines: [{ amount: 3500, categoryId: 'air', id: 'line-1', inDaily: true, position: 0 }],
        otherAmount: null,
        otherInDaily: true,
        tripId: 'trip-1',
        updatedAt: new Date(),
      },
      readOnly: false,
      trip,
    });

    const { budget } = await setup.report('user-1', 'trip-1', { today: '2027-05-01' });

    expect(budget?.other).toMatchObject({ budgeted: null, difference: null, state: 'NONE' });
  });

  it('SHOULD answer 422 for a trip without dates', async () => {
    spies.budget.mockResolvedValue({
      budget: null,
      readOnly: false,
      trip: { ...trip, status: TripStatus.IDEA },
    });

    await expect(setup.report('user-1', 'trip-1', { today: '2027-05-01' })).rejects.toMatchObject({
      response: { code: 'TRIP_IS_IDEA' },
      status: 422,
    });
  });
});

describe('compare', () => {
  const second = tripFixture({
    endDate: '2027-06-05',
    id: 'trip-2',
    name: 'Nordeste',
    startDate: '2027-06-01',
    status: TripStatus.DONE,
  });

  beforeEach(() => {
    spies.compare.mockResolvedValue({
      budgets: {
        'trip-1': {
          lines: [{ amount: 8000, categoryId: 'air', id: 'l', inDaily: true, position: 0 }],
          otherAmount: null,
          otherInDaily: true,
          tripId: 'trip-1',
          updatedAt: new Date(),
        },
      },
      trips: [trip, second],
    });
    spies.detail.mockResolvedValue({
      approxMissing: { 'trip-1': 0, 'trip-2': 0 },
      rows: {
        'trip-1': [detailRow({ brl: 4000, categoryId: 'air' })],
        'trip-2': [detailRow({ brl: 1000, categoryId: 'transport' })],
      },
    });
  });

  it('SHOULD compare the metrics, mark the lowest AND highest AND join the root categories', async () => {
    const result = await setup.compare('user-1', {
      ids: ['trip-1', 'trip-2'],
      today: '2027-07-01',
    });

    expect(result.trips[0]).toMatchObject({ budgetUsedBp: 5000, days: 15, total: 4000 });
    expect(result.trips[1]).toMatchObject({ budgetUsedBp: null, days: 5, total: 1000 });
    expect(result.marks.total).toEqual({ highest: 'trip-1', lowest: 'trip-2' });
    expect(result.marks.budgetUsedBp).toBeNull();
    expect(result.categories).toHaveLength(1);
    expect(result.categories[0]).toMatchObject({
      amounts: { 'trip-1': 4000, 'trip-2': 1000 },
      name: 'Transport',
    });
    expect(spies.detail).toHaveBeenCalledTimes(1);
  });

  it('SHOULD fold a root the caller cannot read into no category', async () => {
    spies.lookups.mockResolvedValue([]);

    const result = await setup.compare('user-1', { ids: ['trip-1', 'trip-2'] });

    expect(result.categories[0].name).toBeNull();
  });
});

describe('candidates', () => {
  it('SHOULD map the trips AND the default selection', async () => {
    spies.candidates.mockResolvedValue({
      defaultIds: ['trip-1'],
      items: [trip],
      nextCursor: 'c',
    });

    await expect(setup.candidates('user-1', {})).resolves.toEqual({
      defaultIds: ['trip-1'],
      items: [
        {
          endDate: '2027-04-26',
          id: 'trip-1',
          name: 'Portugal',
          startDate: '2027-04-12',
          status: TripStatus.DONE,
        },
      ],
      nextCursor: 'c',
    });
  });
});

describe('closing fields (spec 163 FR 22)', () => {
  it('SHOULD carry the IOF paid AND the closed date, null while open', async () => {
    const open = await setup.report('user-1', 'trip-1', { today: '2027-05-01' });

    expect(open).toMatchObject({ closedAt: null, iofPaid: 3500 });

    spies.budget.mockResolvedValue({
      budget: null,
      readOnly: false,
      trip: { ...trip, closedAt: new Date('2027-05-02T10:00:00.000Z') },
    });

    const closed = await setup.report('user-1', 'trip-1', { today: '2027-05-01' });

    expect(closed.closedAt).toBe('2027-05-02T10:00:00.000Z');
  });
  describe('idea guard (spec 164 FR 22)', () => {
    it('SHOULD refuse comparing an idea with 422 TRIP_IS_IDEA', async () => {
      spies.compare.mockResolvedValue({
        budgets: {},
        trips: [{ ...trip, endDate: undefined, startDate: undefined, status: TripStatus.IDEA }],
      });

      await expect(
        setup.compare('user-1', { ids: ['trip-1', 'trip-2'], today: '2027-05-01' }),
      ).rejects.toMatchObject({
        response: { code: 'TRIP_IS_IDEA' },
        status: 422,
      });
      expect(spies.detail).not.toHaveBeenCalled();
    });
  });
});
