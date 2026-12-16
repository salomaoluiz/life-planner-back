import { Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { TripBudgetService } from '@api/travel/v1/trip-budget.service';
import { TripExpenseService } from '@api/travel/v1/trip-expense.service';
import { TripWalletValuationService } from '@api/travel/v1/trip-wallet-valuation.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { FindTripLinkCandidatesUseCase } from '@finance/application/use-case/FindTripLinkCandidatesUseCase';
import { FindTripRowsUseCase } from '@finance/application/use-case/FindTripRowsUseCase';
import { LinkRowsToTripUseCase } from '@finance/application/use-case/LinkRowsToTripUseCase';
import { UnlinkRowsFromTripUseCase } from '@finance/application/use-case/UnlinkRowsFromTripUseCase';
import { TripGroupType, TripUnlinkScope } from '@finance/domain/entity/TripLink';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { ApplyDefaultTripShareUseCase } from '@travel/application/use-case/ApplyDefaultTripShareUseCase';
import { AssertTripLinkableUseCase } from '@travel/application/use-case/AssertTripLinkableUseCase';
import { GetTripBookingsUseCase } from '@travel/application/use-case/GetTripBookingsUseCase';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';

const spies = {
  applyDefault: jest.fn(),
  assert: jest.fn(),
  bookings: jest.fn(),
  budgetFilter: jest.fn(),
  candidates: jest.fn(),
  families: jest.fn(),
  fxRates: jest.fn(),
  link: jest.fn(),
  rows: jest.fn(),
  unlink: jest.fn(),
};
const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: false, owner: OwnerType.FAMILY, ownerId: 'fam-1' },
];
const trip = tripFixture({
  endDate: '2027-03-20',
  id: 'trip-1',
  owner: OwnerType.FAMILY,
  ownerId: 'fam-1',
  startDate: '2027-03-01',
  travelers: [
    {
      formerMember: false,
      id: 'a',
      kind: 'MEMBER' as never,
      name: 'Ana',
      travelModeOff: false,
      userId: 'user-2',
    },
    {
      formerMember: false,
      id: 'b',
      kind: 'GUEST' as never,
      name: 'Guest',
      travelModeOff: false,
      userId: null,
    },
  ],
});
const ref = {
  endDate: '2027-03-20',
  id: 'trip-1',
  owner: 'FAMILY',
  ownerId: 'fam-1',
  startDate: '2027-03-01',
};
let setup: TripExpenseService;

function provide(token: Type, execute: jest.Mock) {
  return { provide: token, useValue: { execute } };
}

beforeEach(async () => {
  jest.resetAllMocks();
  spies.families.mockResolvedValue([{ archived: false, familyId: 'fam-1' }]);
  spies.assert.mockResolvedValue(trip);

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
      TripExpenseService,
      provide(AssertTripLinkableUseCase, spies.assert),
      provide(FindTripRowsUseCase, spies.rows),
      provide(FindTripLinkCandidatesUseCase, spies.candidates),
      provide(LinkRowsToTripUseCase, spies.link),
      provide(UnlinkRowsFromTripUseCase, spies.unlink),
      provide(GetUserFamilyAccessUseCase, spies.families),
      provide(GetFxRatesOnOrBeforeUseCase, spies.fxRates),
      provide(GetTripBookingsUseCase, spies.bookings),
      provide(ApplyDefaultTripShareUseCase, spies.applyDefault),
      { provide: TripBudgetService, useValue: { expenseFilter: spies.budgetFilter } },
    ],
  }).compile();

  setup = module.get(TripExpenseService);
});

describe('TripExpenseService (spec 146)', () => {
  it('SHOULD filter the rows by the categories of a budget line', async () => {
    spies.rows.mockResolvedValue({ approx: {}, categories: [], count: 0, items: [], totals: [] });
    spies.budgetFilter.mockResolvedValue({ categoryIds: ['cat-1'] });

    await setup.expenses('user-1', 'trip-1', { budgetLineId: 'line-1', today: '2027-03-05' });

    expect(spies.budgetFilter).toHaveBeenCalledWith('user-1', 'trip-1', 'line-1');
    expect(spies.rows).toHaveBeenCalledWith(expect.objectContaining({ categoryIds: ['cat-1'] }));
  });

  it('SHOULD not read the budget WHEN no line is asked for', async () => {
    spies.rows.mockResolvedValue({ approx: {}, categories: [], count: 0, items: [], totals: [] });

    await setup.expenses('user-1', 'trip-1', { today: '2027-03-05' });

    expect(spies.budgetFilter).not.toHaveBeenCalled();
  });
});

describe('TripExpenseService (spec 144)', () => {
  it('SHOULD read the expenses of a readable trip AND name the payer of a personal row', async () => {
    spies.rows.mockResolvedValue({
      approx: { approxBrl: 10, approxMissing: 0, estimatedBrl: 0, estimatedCount: 0 },
      categories: [{ color: '#112233', icon: 'cart', id: 'cat-1', name: 'Food' }],
      count: 2,
      items: [
        {
          canOpen: true,
          canRemove: true,
          categoryId: 'cat-1',
          outsideTotal: true,
          projected: true,
        },
        {
          canOpen: false,
          canRemove: false,
          categoryId: 'cat-1',
          payerUserId: 'user-2',
          personal: true,
        },
        {
          canOpen: false,
          canRemove: false,
          categoryId: 'cat-1',
          payerUserId: 'user-9',
          personal: true,
        },
      ],
      nextCursor: null,
      totals: [{ currency: 'BRL', planned: 0, spent: 10 }],
    });

    const result = await setup.expenses('user-1', 'trip-1', { cursor: 'c', today: '2027-03-05' });

    expect(spies.assert).toHaveBeenCalledWith({ accessibleOwners: owners, id: 'trip-1' });
    expect(spies.rows).toHaveBeenCalledWith({
      accessibleOwners: owners,
      actorUserId: 'user-1',
      bookingId: undefined,
      cursor: 'c',
      estimatedOnly: false,
      resolveRates: expect.any(Function),
      today: '2027-03-05',
      trip: ref,
    });
    expect(result.items[0]).toMatchObject({ outsideTotal: true, projected: true });
    expect(result.items[1]).toMatchObject({ payer: { id: 'user-2', name: 'Ana' } });
    expect(result.items[2]).toMatchObject({ payer: { id: 'user-9', name: '' } });
    expect(result.lookups.categories).toHaveLength(1);
    expect(result.lookups.bookings).toEqual([]);
    expect(spies.bookings).not.toHaveBeenCalled();
    expect(result.count).toBe(2);
    expect(result.approx).toEqual({
      approxBrl: 10,
      approxMissing: 0,
      estimatedBrl: 0,
      estimatedCount: 0,
    });
  });

  it('SHOULD ask only for the estimated rows AND read the rates through investment WHEN told', async () => {
    spies.rows.mockResolvedValue({
      approx: {},
      categories: [],
      count: 0,
      items: [],
      nextCursor: null,
      totals: [],
    });
    spies.fxRates.mockResolvedValue([{ currency: 'EUR', date: '2027-03-10', rate: '6' }]);

    await setup.expenses('user-1', 'trip-1', { estimated: true });

    const input = spies.rows.mock.calls[0][0];
    const needs = [{ currency: 'EUR', date: '2027-03-10' }];

    expect(input.estimatedOnly).toBe(true);
    expect(await input.resolveRates(needs)).toEqual([
      { currency: 'EUR', date: '2027-03-10', rate: '6' },
    ]);
    expect(spies.fxRates).toHaveBeenCalledWith({ needs });
  });

  it('SHOULD use the UTC day WHEN the client sends none', async () => {
    spies.rows.mockResolvedValue({
      categories: [],
      count: 0,
      items: [],
      nextCursor: null,
      totals: [],
    });

    await setup.expenses('user-1', 'trip-1', {});

    expect(spies.rows).toHaveBeenCalledWith(
      expect.objectContaining({ today: new Date().toISOString().slice(0, 10) }),
    );
  });

  it('SHOULD list the candidates without the owner of the rows', async () => {
    spies.candidates.mockResolvedValue({
      items: [
        {
          currency: 'BRL',
          date: '2027-02-01',
          description: 'Flights',
          frequency: { interval: 1, unit: 'MONTH' },
          groupId: 'p1',
          groupType: TripGroupType.INSTALLMENT_PLAN,
          installmentCount: 10,
          owner: OwnerType.USER,
          ownerId: 'user-1',
          projected: true,
          sourceName: 'Visa',
          value: 138000,
        },
        {
          currency: 'BRL',
          date: '2027-02-02',
          description: 'Taxi',
          groupId: 'g2',
          groupType: TripGroupType.SINGLE,
          owner: OwnerType.USER,
          ownerId: 'user-1',
          value: 900,
        },
      ],
      nextCursor: 'x',
    });

    const result = await setup.candidates('user-1', 'trip-1', { source: 'ALL' });

    expect(result.nextCursor).toBe('x');
    expect(result.items[0]).toEqual({
      currency: 'BRL',
      date: '2027-02-01',
      description: 'Flights',
      frequency: { interval: 1, unit: 'MONTH' },
      groupId: 'p1',
      groupType: 'INSTALLMENT_PLAN',
      installmentCount: 10,
      projected: true,
      sourceName: 'Visa',
      value: 138000,
    });
    expect(result.items[1]).not.toHaveProperty('owner');
    expect(spies.candidates).toHaveBeenCalledWith(
      expect.objectContaining({ accessibleOwners: owners, actorUserId: 'user-1', trip: ref }),
    );
  });

  it('SHOULD link the groups AFTER checking the trip is writable', async () => {
    spies.link.mockResolvedValue({ linked: 11 });
    const items = [{ groupId: 'p1', groupType: TripGroupType.INSTALLMENT_PLAN }];

    await expect(setup.link('user-1', 'trip-1', items)).resolves.toEqual({ linked: 11 });
    expect(spies.assert).toHaveBeenCalledWith({
      accessibleOwners: owners,
      id: 'trip-1',
      write: true,
    });
    expect(spies.link).toHaveBeenCalledWith({
      accessibleOwners: owners,
      actorUserId: 'user-1',
      items,
      trip: ref,
    });
    expect(spies.applyDefault).toHaveBeenCalledWith({
      targets: [{ id: 'p1', kind: 'INSTALLMENT_PLAN' }],
      tripId: 'trip-1',
    });
  });

  it('SHOULD give the default share to single rows AND leave transfers out (spec 159 FR 5)', async () => {
    spies.link.mockResolvedValue({ linked: 2 });

    await setup.link('user-1', 'trip-1', [
      { groupId: 'r1', groupType: TripGroupType.SINGLE },
      { groupId: 't1', groupType: TripGroupType.TRANSFER },
    ]);

    expect(spies.applyDefault).toHaveBeenCalledWith({
      targets: [{ id: 'r1', kind: 'TRANSACTION' }],
      tripId: 'trip-1',
    });
  });

  it('SHOULD unlink a row with its scope AFTER checking the trip is writable', async () => {
    await setup.unlink('user-1', 'trip-1', 'row-1', TripUnlinkScope.THIS_AND_NEXT);

    expect(spies.assert).toHaveBeenCalledWith({
      accessibleOwners: owners,
      id: 'trip-1',
      write: true,
    });
    expect(spies.unlink).toHaveBeenCalledWith({
      accessibleOwners: owners,
      actorUserId: 'user-1',
      rowId: 'row-1',
      scope: 'THIS_AND_NEXT',
      trip: ref,
    });
  });

  it('SHOULD not touch the rows WHEN the trip cannot be read', async () => {
    spies.assert.mockRejectedValue(new Error('404'));

    await expect(setup.expenses('user-1', 'x', {})).rejects.toThrow('404');
    expect(spies.rows).not.toHaveBeenCalled();
  });
});

describe('TripExpenseService (spec 151)', () => {
  it('SHOULD name the bookings the items pay AND pass the booking filter', async () => {
    spies.rows.mockResolvedValue({
      approx: {},
      categories: [],
      count: 1,
      items: [{ bookingId: 'book-1', canOpen: true, canRemove: true, categoryId: 'cat-1' }],
      totals: [],
    });
    spies.bookings.mockResolvedValue({
      all: [
        { id: 'book-1', kind: 'LODGING', title: 'Hotel Alfama Lisboa' },
        { id: 'book-2', kind: 'FLIGHT', title: 'Not used' },
      ],
    });

    const result = await setup.expenses('user-1', 'trip-1', {
      bookingId: 'NONE',
      today: '2027-03-05',
    });

    expect(spies.rows).toHaveBeenCalledWith(expect.objectContaining({ bookingId: 'NONE' }));
    expect(result.items[0]).toMatchObject({ bookingId: 'book-1' });
    expect(result.lookups.bookings).toEqual([
      { id: 'book-1', kind: 'LODGING', title: 'Hotel Alfama Lisboa' },
    ]);
  });
});
