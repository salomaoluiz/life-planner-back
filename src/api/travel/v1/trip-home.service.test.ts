import { Test } from '@nestjs/testing';

import { ItineraryService } from '@api/travel/v1/itinerary.service';
import { PlaceService } from '@api/travel/v1/place.service';
import { TripBookingService } from '@api/travel/v1/trip-booking.service';
import { TripBudgetService } from '@api/travel/v1/trip-budget.service';
import { TripClosingService } from '@api/travel/v1/trip-closing.service';
import { TripCurrencyService } from '@api/travel/v1/trip-currency.service';
import { TripDayService } from '@api/travel/v1/trip-day.service';
import { TripHomeService } from '@api/travel/v1/trip-home.service';
import { TripSavingsGoalService } from '@api/travel/v1/trip-savings-goal.service';
import { TripSettlementService } from '@api/travel/v1/trip-settlement.service';
import { TripWalletValuationService } from '@api/travel/v1/trip-wallet-valuation.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { FindTripRowsUseCase } from '@finance/application/use-case/FindTripRowsUseCase';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { FindHomeTripsUseCase } from '@travel/application/use-case/FindHomeTripsUseCase';
import { GetHomeChecklistCountsUseCase } from '@travel/application/use-case/GetHomeChecklistCountsUseCase';
import { GetStoredTripWeatherLinesUseCase } from '@travel/application/use-case/GetStoredTripWeatherLinesUseCase';
import { SetHomeDismissalUseCase } from '@travel/application/use-case/SetHomeDismissalUseCase';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { TripStatus } from '@travel/domain/enum';
import { HomeMoment, HomePlacement } from '@travel/domain/service/TripHomeMoment';

const spies = {
  bookings: jest.fn(),
  budget: jest.fn(),
  checklist: jest.fn(),
  closingPending: jest.fn(),
  day: jest.fn(),
  dismissal: jest.fn(),
  families: jest.fn(),
  find: jest.fn(),
  fxRates: jest.fn(),
  itinerary: jest.fn(),
  places: jest.fn(),
  rows: jest.fn(),
  savingsLines: jest.fn(),
  settlementLines: jest.fn(),
  weather: jest.fn(),
};
const today = '2027-04-14';
let setup: TripHomeService;

function provide(token: unknown, execute: jest.Mock) {
  return { provide: token as never, useValue: { execute } };
}
function tripOf(status: TripStatus, over = {}) {
  return tripFixture({ endDate: '2027-04-26', startDate: '2027-04-12', status, ...over });
}
function view(status: TripStatus, over = {}) {
  return { ...tripOf(status, over), readOnly: false };
}
const itinerary = {
  counts: { days: 15, planned: 5 },
  lookups: { bookings: [{ id: 'b1' }], places: [{ id: 'p1' }] },
  nextBooking: { bookingId: 'b1', date: '2027-04-15', event: 'CHECK_IN' },
  preview: [
    {
      date: today,
      destinationId: 'dest-2',
      items: [{ id: 'i1' }, { id: 'i2' }, { id: 'i3' }, { id: 'i4' }, { id: 'i5' }],
    },
  ],
  tomorrowFirst: { name: 'Museum', startTime: '09:00' },
};

beforeEach(async () => {
  jest.resetAllMocks();
  spies.checklist.mockResolvedValue(new Map());
  spies.weather.mockResolvedValue(new Map());
  spies.settlementLines.mockResolvedValue([]);
  spies.closingPending.mockResolvedValue(0);
  spies.savingsLines.mockResolvedValue(new Map());
  spies.families.mockResolvedValue([{ archived: false, familyId: 'fam-1' }]);
  spies.bookings.mockResolvedValue({ totals: { leftToPayBrl: 124000, toBook: 2 } });
  spies.budget.mockResolvedValue({ budget: { total: { amount: 1800000, usedBp: 3500 } } });
  spies.day.mockResolvedValue({ available: true, dayNumber: 3, state: 'OK' });
  spies.itinerary.mockResolvedValue(itinerary);
  spies.places.mockResolvedValue({ counts: { must: 4, total: 12 } });
  spies.rows.mockResolvedValue({
    approx: { approxBrl: 642000, approxMissing: 1, estimatedBrl: 0, estimatedCount: 3 },
  });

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
      {
        provide: TripCurrencyService,
        useValue: { homeLines: jest.fn().mockResolvedValue(new Map()) },
      },
      TripHomeService,
      provide(FindHomeTripsUseCase, spies.find),
      provide(SetHomeDismissalUseCase, spies.dismissal),
      provide(GetHomeChecklistCountsUseCase, spies.checklist),
      provide(GetStoredTripWeatherLinesUseCase, spies.weather),
      provide(GetUserFamilyAccessUseCase, spies.families),
      provide(FindTripRowsUseCase, spies.rows),
      provide(GetFxRatesOnOrBeforeUseCase, spies.fxRates),
      { provide: TripDayService, useValue: { get: spies.day } },
      { provide: ItineraryService, useValue: { getItinerary: spies.itinerary } },
      { provide: TripBookingService, useValue: { list: spies.bookings } },
      { provide: PlaceService, useValue: { listPlaces: spies.places } },
      { provide: TripBudgetService, useValue: { get: spies.budget } },
      { provide: TripSettlementService, useValue: { homeLines: spies.settlementLines } },
      { provide: TripClosingService, useValue: { pendingTotal: spies.closingPending } },
      { provide: TripSavingsGoalService, useValue: { homeLines: spies.savingsLines } },
    ],
  }).compile();

  setup = module.get(TripHomeService);
});

describe('TripHomeService (spec 154)', () => {
  it('SHOULD build a DURING card from the day summary and the itinerary summary', async () => {
    spies.find.mockResolvedValue({
      cards: [{ moment: HomeMoment.DURING, trip: view(TripStatus.IN_PROGRESS) }],
      moreCount: 0,
      placement: HomePlacement.TOP,
    });

    const result = await setup.get('user-1', { today });
    const during = result.cards[0].during;

    expect(spies.day).toHaveBeenCalledWith('user-1', 'trip-1', { summary: true, today });
    expect(spies.itinerary).toHaveBeenCalledWith('user-1', 'trip-1', true, today);
    expect(during).toMatchObject({
      cityDestinationId: 'dest-2',
      dayNumber: 3,
      itinerary: {
        moreCount: 2,
        nextBooking: itinerary.nextBooking,
        tomorrowFirst: itinerary.tomorrowFirst,
      },
      lookups: { bookings: [{ id: 'b1' }], places: [{ id: 'p1' }] },
      totalDays: 15,
    });
    expect(during?.itinerary.items).toHaveLength(3);
    expect(result.placement).toBe(HomePlacement.TOP);
    expect(result.cards[0].trip).toMatchObject({ canWrite: true, id: 'trip-1' });
  });

  it('SHOULD fall back to the first destination and omit the optional itinerary parts WHEN today has no day', async () => {
    spies.itinerary.mockResolvedValue({
      ...itinerary,
      nextBooking: null,
      preview: [],
      tomorrowFirst: null,
    });
    spies.day.mockResolvedValue({ available: true, state: 'OK' });
    spies.find.mockResolvedValue({
      cards: [{ moment: HomeMoment.DURING, trip: view(TripStatus.IN_PROGRESS) }],
      moreCount: 0,
      placement: HomePlacement.TOP,
    });

    const during = (await setup.get('user-1', { today })).cards[0].during;

    expect(during).toMatchObject({
      cityDestinationId: 'dest-1',
      dayNumber: 3,
      itinerary: { items: [], moreCount: 0 },
    });
    expect(during?.itinerary).not.toHaveProperty('nextBooking');
    expect(during?.itinerary).not.toHaveProperty('tomorrowFirst');
  });

  it('SHOULD build a BEFORE card with the ordered lines and the countdown', async () => {
    spies.find.mockResolvedValue({
      cards: [
        { moment: HomeMoment.BEFORE, trip: view(TripStatus.PLANNING, { startDate: '2027-05-30' }) },
      ],
      moreCount: 1,
      placement: HomePlacement.AFTER_INVESTMENTS,
    });

    spies.checklist.mockResolvedValue(
      new Map([['trip-1', { done: 5, late: 2, nextDue: '2027-04-20', total: 12 }]]),
    );

    const result = await setup.get('user-1', { ownerIds: ['fam-1'], today });

    expect(spies.checklist).toHaveBeenCalledTimes(1);
    expect(spies.checklist).toHaveBeenCalledWith({ today, tripIds: ['trip-1'] });
    expect(spies.find).toHaveBeenCalledWith(
      expect.objectContaining({ ownerIds: ['fam-1'], today, userId: 'user-1' }),
    );
    expect(result.moreCount).toBe(1);
    expect(result.cards[0].before).toEqual({
      daysToStart: 46,
      lines: [
        { done: 5, kind: 'CHECKLIST', late: 2, nextDue: '2027-04-20', total: 12 },
        { kind: 'BOOKINGS', leftToPay: 124000, toBook: 2 },
        { kind: 'BUDGET', total: 1800000, usedBp: 3500 },
        { kind: 'ITINERARY', plannedDays: 5, totalDays: 15 },
      ],
      started: false,
    });
  });

  it('SHOULD add the savings line right after the checklist, reading the goals of the BEFORE trips once (spec 161)', async () => {
    spies.find.mockResolvedValue({
      cards: [
        { moment: HomeMoment.BEFORE, trip: view(TripStatus.PLANNING, { startDate: '2027-05-30' }) },
        { moment: HomeMoment.DURING, trip: view(TripStatus.IN_PROGRESS, { id: 'trip-2' }) },
      ],
      moreCount: 0,
      placement: HomePlacement.AFTER_INVESTMENTS,
    });
    spies.checklist.mockResolvedValue(
      new Map([['trip-1', { done: 5, late: 0, nextDue: null, total: 12 }]]),
    );
    spies.savingsLines.mockResolvedValue(
      new Map([['trip-1', { percentBp: 4133, perMonth: 80000, state: 'ON_TRACK' }]]),
    );

    const result = await setup.get('user-1', { today });

    expect(spies.savingsLines).toHaveBeenCalledTimes(1);
    expect(spies.savingsLines.mock.calls[0][1]).toHaveLength(1);
    expect(result.cards[0].before?.lines.map((line) => line.kind)).toEqual([
      'CHECKLIST',
      'SAVINGS',
      'BOOKINGS',
      'BUDGET',
    ]);
    expect(result.cards[0].before?.lines[1]).toEqual({
      kind: 'SAVINGS',
      percentBp: 4133,
      perMonth: 80000,
      state: 'ON_TRACK',
    });
  });

  it('SHOULD mark a PLANNING trip that already started and ask for the budget WHEN it has none', async () => {
    spies.budget.mockResolvedValue({ budget: null });
    spies.find.mockResolvedValue({
      cards: [{ moment: HomeMoment.BEFORE, trip: view(TripStatus.PLANNING) }],
      moreCount: 0,
      placement: HomePlacement.AFTER_INVESTMENTS,
    });

    const before = (await setup.get('user-1', { today })).cards[0].before;

    expect(before?.started).toBe(true);
    expect(before?.daysToStart).toBe(0);
    expect(before?.lines).toContainEqual({ kind: 'BUDGET', total: null });
    expect(before?.lines[0]).toEqual({ kind: 'CHECKLIST', total: 0 });
  });

  it('SHOULD give the card trip only the id, name and country of each destination (spec 158: no weather city)', async () => {
    spies.find.mockResolvedValue({
      cards: [
        {
          moment: HomeMoment.BEFORE,
          trip: view(TripStatus.PLANNING, {
            destinations: [
              {
                countryCode: 'PT',
                geo: {
                  elevation: 2,
                  label: 'Lisboa',
                  latitude: 38.7,
                  longitude: -9.1,
                  sourceId: 1,
                  timezone: 'Europe/Lisbon',
                },
                geoStatus: 'RESOLVED',
                id: 'dest-1',
                name: 'Lisbon',
              },
            ],
          }),
        },
      ],
      moreCount: 0,
      placement: HomePlacement.AFTER_INVESTMENTS,
    });

    const { trip } = (await setup.get('user-1', { today })).cards[0];

    expect(trip.destinations).toEqual([{ countryCode: 'PT', id: 'dest-1', name: 'Lisbon' }]);
  });

  it('SHOULD add the stored weather line WHEN the trip starts in 16 days or less (spec 158 FR 24)', async () => {
    spies.weather.mockResolvedValue(
      new Map([
        [
          'trip-1',
          {
            line: { cities: 1, destinationId: 'dest-1', max: 18, min: 15, rainDays: 2 },
            startDay: null,
          },
        ],
      ]),
    );
    spies.find.mockResolvedValue({
      cards: [
        { moment: HomeMoment.BEFORE, trip: view(TripStatus.PLANNING, { startDate: '2027-04-24' }) },
      ],
      moreCount: 0,
      placement: HomePlacement.AFTER_INVESTMENTS,
    });

    const lines = (await setup.get('user-1', { today })).cards[0].before?.lines;

    expect(spies.weather).toHaveBeenCalledTimes(1);
    expect(spies.weather).toHaveBeenCalledWith({
      now: expect.any(Date),
      trips: [
        expect.objectContaining({ endDate: '2027-04-26', id: 'trip-1', startDate: '2027-04-24' }),
      ],
    });
    expect(lines).toContainEqual({
      cities: 1,
      destinationId: 'dest-1',
      kind: 'WEATHER',
      max: 18,
      min: 15,
      rainDays: 2,
    });
  });

  it('SHOULD NOT read the weather WHEN the trip is far, already started or no card is BEFORE', async () => {
    spies.find.mockResolvedValue({
      cards: [
        {
          moment: HomeMoment.BEFORE,
          trip: view(TripStatus.PLANNING, { endDate: '2027-06-10', startDate: '2027-05-30' }),
        },
        { moment: HomeMoment.BEFORE, trip: view(TripStatus.PLANNING, { id: 'trip-2' }) },
        { moment: HomeMoment.DURING, trip: view(TripStatus.IN_PROGRESS, { id: 'trip-3' }) },
      ],
      moreCount: 0,
      placement: HomePlacement.TOP,
    });

    await setup.get('user-1', { today });

    expect(spies.weather).not.toHaveBeenCalled();
  });

  it('SHOULD NOT read the checklist counts WHEN no card is BEFORE', async () => {
    spies.find.mockResolvedValue({
      cards: [{ moment: HomeMoment.DURING, trip: view(TripStatus.IN_PROGRESS) }],
      moreCount: 0,
      placement: HomePlacement.TOP,
    });

    await setup.get('user-1', { today });

    expect(spies.checklist).not.toHaveBeenCalled();
  });

  it('SHOULD build an AFTER card from the trip totals, the budget and the bookings', async () => {
    spies.find.mockResolvedValue({
      cards: [
        {
          moment: HomeMoment.AFTER,
          trip: { ...view(TripStatus.DONE, { endDate: '2027-04-12' }), readOnly: true },
        },
      ],
      moreCount: 0,
      placement: HomePlacement.AFTER_INVESTMENTS,
    });

    const card = (await setup.get('user-1', { today })).cards[0];

    expect(card.after).toEqual({
      approxMissing: 1,
      bookingsLeftToPay: 124000,
      budget: { total: 1800000, usedBp: 3500 },
      daysSinceEnd: 2,
      estimatedCount: 3,
      lines: [],
      totalApproxBrl: 642000,
    });
    expect(card.trip.canWrite).toBe(false);
  });

  it('SHOULD carry the settlement line the settlement service answers (spec 160 FR 24)', async () => {
    const line = {
      amount: 89000,
      debtor: 'TRAVELER:t5',
      debtorName: 'Bia',
      householdOwes: false,
      kind: 'SETTLEMENT',
      moreCount: 1,
    };

    spies.settlementLines.mockResolvedValue([line]);
    spies.find.mockResolvedValue({
      cards: [{ moment: HomeMoment.AFTER, trip: view(TripStatus.DONE, { endDate: '2027-04-12' }) }],
      moreCount: 0,
      placement: HomePlacement.AFTER_INVESTMENTS,
    });

    const card = (await setup.get('user-1', { today })).cards[0];

    expect(card.after?.lines).toEqual([line]);
  });

  it('SHOULD report no budget on an AFTER card WHEN there is none', async () => {
    spies.budget.mockResolvedValue({ budget: null });
    spies.find.mockResolvedValue({
      cards: [
        { moment: HomeMoment.AFTER, trip: view(TripStatus.IN_PROGRESS, { currency: 'EUR' }) },
      ],
      moreCount: 0,
      placement: HomePlacement.TOP,
    });

    const card = (await setup.get('user-1', { today })).cards[0];

    expect(card.after?.budget).toBeNull();
    expect(card.trip.currency).toBe('EUR');
  });

  it('SHOULD resolve the rates for the rows through the investment use case', async () => {
    spies.find.mockResolvedValue({
      cards: [{ moment: HomeMoment.AFTER, trip: view(TripStatus.DONE) }],
      moreCount: 0,
      placement: HomePlacement.AFTER_INVESTMENTS,
    });
    spies.fxRates.mockResolvedValue([]);

    await setup.get('user-1', { today });
    const input = spies.rows.mock.calls[0][0];

    await input.resolveRates([{ currency: 'EUR', date: today }]);

    expect(spies.fxRates).toHaveBeenCalledWith({ needs: [{ currency: 'EUR', date: today }] });
  });

  it('SHOULD return an empty section WHEN no trip qualifies', async () => {
    spies.find.mockResolvedValue({ cards: [], moreCount: 0, placement: null });

    await expect(setup.get('user-1', { today })).resolves.toEqual({
      cards: [],
      moreCount: 0,
      placement: null,
    });
  });

  it('SHOULD pass the dismissal to the use case with the caller owners', async () => {
    await setup.dismiss('user-1', 'trip-1', true);

    expect(spies.dismissal).toHaveBeenCalledWith({
      accessibleOwners: [
        { owner: 'USER', ownerId: 'user-1' },
        { archived: false, owner: 'FAMILY', ownerId: 'fam-1' },
      ],
      dismissed: true,
      id: 'trip-1',
      userId: 'user-1',
    });
  });
});
