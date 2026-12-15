import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  noticeBookingFixture,
  noticeTripFixture,
} from '@travel/domain/entity/mocks/tripNotice.fixture';
import { TripBookingKind, TripStatus } from '@travel/domain/enum';

import { TravelNoticeCollector } from './TravelNoticeCollector';

const payments = { compute: jest.fn(), leftToPayOf: jest.fn() };
const check = { execute: jest.fn() };
const findData = { execute: jest.fn() };
const access = { execute: jest.fn() };
const logger = { log: jest.fn() };
const budget = { get: jest.fn() };
const day = { get: jest.fn() };
const weather = { execute: jest.fn() };
const setup = new TravelNoticeCollector(
  payments as never,
  check as never,
  findData as never,
  access as never,
  logger,
  budget as never,
  day as never,
  weather as never,
);
const request = {
  localDate: '2027-02-10',
  localMinutes: { 'user-1': 1230 },
  ownerNames: {},
  owners: [],
  userIds: ['user-1'],
};

function data(overrides = {}, bookings = [noticeBookingFixture()]) {
  findData.execute.mockResolvedValue({
    bookings,
    checklist: [],
    trips: [noticeTripFixture({ owner: OwnerType.USER, ...overrides })],
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  access.execute.mockResolvedValue([]);
  check.execute.mockResolvedValue([]);
  budget.get.mockResolvedValue({ budget: null });
  day.get.mockResolvedValue({ available: false });
  weather.execute.mockResolvedValue(new Map());
});

describe('TravelNoticeCollector eve weather (spec 158 FR 27)', () => {
  const stored = new Map([
    [
      'trip-1',
      {
        line: null,
        startDay: { city: 'Lisboa', date: '2027-02-11', max: 18, min: 11, rainChance: 20 },
      },
    ],
  ]);

  it('SHOULD add the eve line with the weather sentence of the first day', async () => {
    data({ startDate: '2027-02-11' }, []);
    weather.execute.mockResolvedValue(stored);

    const items = await setup.collect(request);
    const eve = items.find((item) => item.snapshot.event === 'EVE');

    expect(weather.execute).toHaveBeenCalledWith({
      now: expect.any(Date),
      trips: [expect.objectContaining({ id: 'trip-1', startDate: '2027-02-11' })],
    });
    expect(eve).toMatchObject({
      snapshot: {
        event: 'EVE',
        tripName: 'Portugal',
        weather: { city: 'Lisboa', max: 18, min: 11, rain: 'UNLIKELY' },
      },
      sourceId: 'trip-1:EVE',
      type: 'TRAVEL_STATUS',
      userIds: ['user-1'],
    });
  });

  it('SHOULD add nothing WHEN nothing is stored, the trip is muted OR it does not start tomorrow', async () => {
    data({ startDate: '2027-02-11' }, []);

    expect((await setup.collect(request)).some((item) => item.snapshot.event === 'EVE')).toBe(
      false,
    );

    weather.execute.mockResolvedValue(stored);
    data({
      startDate: '2027-02-11',
      travelers: [{ id: 't', muted: true, travelModeOff: false, userId: 'user-1' }],
    });
    expect((await setup.collect(request)).some((item) => item.snapshot.event === 'EVE')).toBe(
      false,
    );

    data({ startDate: '2027-02-14' });
    weather.execute.mockClear();
    await setup.collect(request);
    expect(weather.execute).not.toHaveBeenCalled();
  });
});

describe('TravelNoticeCollector summary (spec 157 FR 13-15)', () => {
  it('SHOULD read nothing without users or trips', async () => {
    await expect(setup.collect({ ...request, userIds: [] })).resolves.toEqual([]);
    findData.execute.mockResolvedValue({ bookings: [], checklist: [], trips: [] });
    await expect(setup.collect(request)).resolves.toEqual([]);
  });

  it('SHOULD give the start suggestion and the flight line of the day to the traveler', async () => {
    data();

    const items = await setup.collect(request);

    expect(items.map((item) => item.type).sort()).toEqual(['TRAVEL_BOOKING', 'TRAVEL_STATUS']);
    expect(items.every((item) => item.module === 'TRAVEL' && item.userIds?.[0] === 'user-1')).toBe(
      true,
    );
    expect(items.find((item) => item.type === 'TRAVEL_STATUS')?.route).toBe('/travel/trip/trip-1');
  });

  it('SHOULD read the money of a booking to pay within 7 days with a traveler as reader', async () => {
    data({}, [
      noticeBookingFixture({
        kind: TripBookingKind.LODGING,
        startDate: '2027-02-14',
        totalAmount: 50_000,
      }),
    ]);
    payments.compute.mockResolvedValue({
      money: new Map(),
      payments: new Map([['booking-1', { summary: { leftToPay: 20_000 } }]]),
    });
    payments.leftToPayOf.mockReturnValue(20_000);

    const items = await setup.collect(request);

    expect(payments.compute).toHaveBeenCalledWith(
      'user-1',
      expect.any(Array),
      expect.objectContaining({ id: 'trip-1' }),
      [expect.objectContaining({ id: 'booking-1' })],
      '2027-02-10',
    );
    expect(items.find((item) => item.snapshot.offsetKey === 'LEFT_TO_PAY')).toBeDefined();
  });
});

describe('TravelNoticeCollector urgent (spec 157 FR 16-18)', () => {
  const urgent = { ...request, mode: 'urgent' as const };
  const going = { endDate: '2027-02-20', startDate: '2027-02-08', status: TripStatus.IN_PROGRESS };

  it('SHOULD notify when nobody logged an expense after 20:00 and the day is over budget', async () => {
    data(going);
    day.get.mockResolvedValue({ available: true, state: 'OVER', today: { count: 0 } });

    const items = await setup.collect(urgent);

    expect(items.map((item) => item.type).sort()).toEqual(['TRAVEL_BUDGET', 'TRAVEL_DAY_EXPENSES']);
    expect(items.find((item) => item.type === 'TRAVEL_DAY_EXPENSES')?.route).toBe(
      '/travel/trip/trip-1?add=expense',
    );
    expect(items.find((item) => item.type === 'TRAVEL_BUDGET')?.sourceId).toBe('trip-1:DAY');
  });

  it('SHOULD stay quiet before 20:00, with a logged expense, with the mode off or on the return day', async () => {
    data(going);
    day.get.mockResolvedValue({ available: true, state: 'OK', today: { count: 2 } });
    await expect(setup.collect(urgent)).resolves.toEqual([]);

    day.get.mockResolvedValue({ available: true, state: 'OK', today: { count: 0 } });
    await expect(setup.collect({ ...urgent, localMinutes: { 'user-1': 600 } })).resolves.toEqual(
      [],
    );

    data({
      ...going,
      travelers: [{ id: 't', muted: false, travelModeOff: true, userId: 'user-1' }],
    });
    await expect(setup.collect(urgent)).resolves.toEqual([]);

    data({ ...going, endDate: '2027-02-10' });
    await expect(setup.collect(urgent)).resolves.toEqual([]);
  });

  it('SHOULD turn a budget crossing into an urgent item for that user only', async () => {
    data({ status: TripStatus.PLANNING });
    budget.get.mockResolvedValue({ budget: { total: { state: 'WARNING' } } });
    check.execute.mockResolvedValue([{ level: 'WARNING', tripId: 'trip-1', userId: 'user-1' }]);

    const items = await setup.collect(urgent);

    expect(check.execute).toHaveBeenCalledWith({
      observed: [{ state: 'WARNING', tripId: 'trip-1', userIds: ['user-1'] }],
    });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      route: '/travel/trip/trip-1?focus=budget',
      snapshot: { offsetKey: 'WARNING' },
      sourceId: 'trip-1:WARNING',
      userIds: ['user-1'],
    });
  });

  it('SHOULD log a trip whose readers fail and still check the others', async () => {
    data({ status: TripStatus.PLANNING });
    budget.get.mockRejectedValue(new Error('boom'));

    await expect(setup.collect(urgent)).resolves.toEqual([]);
    expect(logger.log).toHaveBeenCalled();
  });

  it('SHOULD skip a trip with every traveler muted', async () => {
    data({ travelers: [{ id: 't', muted: true, travelModeOff: false, userId: 'user-1' }] });

    await expect(setup.collect(urgent)).resolves.toEqual([]);
    expect(budget.get).not.toHaveBeenCalled();
  });
});
