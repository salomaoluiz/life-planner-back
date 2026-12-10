import { toBookingOutput, TripBookingService } from '@api/travel/v1/trip-booking.service';
import { bookingFixture } from '@travel/domain/entity/mocks/booking.fixture';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { TripBookingStatus } from '@travel/domain/enum';

const spies = {
  candidates: jest.fn(),
  compute: jest.fn(),
  counts: jest.fn().mockResolvedValue({}),
  create: jest.fn(),
  delete: jest.fn(),
  families: jest.fn(),
  get: jest.fn(),
  getAll: jest.fn(),
  link: jest.fn(),
  removeFiles: jest.fn(),
  unlink: jest.fn(),
  update: jest.fn(),
};
const setup = new TripBookingService(
  { execute: spies.getAll } as never,
  { execute: spies.get } as never,
  { execute: spies.create } as never,
  { execute: spies.update } as never,
  { execute: spies.delete } as never,
  { execute: spies.candidates } as never,
  { execute: spies.link } as never,
  { execute: spies.unlink } as never,
  { execute: spies.families } as never,
  {
    compute: spies.compute,
    leftToPayOf: (_b: unknown, s: { leftToPay: null | number }) => s.leftToPay ?? undefined,
  } as never,
  { execute: spies.counts } as never,
  { removeAfterCommit: spies.removeFiles } as never,
);
const trip = tripFixture();
const summary = { approx: false, count: 1, leftToPay: 114000, paid: 228000, scheduled: 0 };
const view = {
  lines: [
    {
      approx: false,
      currency: 'BRL',
      date: '2027-04-10',
      description: 'Deposit',
      groupId: 'g1',
      groupType: 'SINGLE',
      installmentCount: null,
      owner: 'USER',
      ownerId: 'user-1',
      projected: false,
      readOnly: false,
      state: 'PAID',
      value: 228000,
      valueInBooking: 228000,
    },
  ],
  summary,
};

beforeEach(() => {
  jest.resetAllMocks();
  spies.counts.mockResolvedValue({ 'book-1': 2 });
  spies.delete.mockResolvedValue({ storageKeys: [] });
  spies.families.mockResolvedValue([{ archived: false, familyId: 'fam-1' }]);
  spies.compute.mockResolvedValue({
    money: new Map([
      ['book-1', { approx: false, leftToPayBrl: 114000, paidBrl: 228000, totalBrl: 342000 }],
    ]),
    payments: new Map([['book-1', view]]),
  });
});

describe('toBookingOutput', () => {
  it('SHOULD omit the empty fields AND give the itinerary days', () => {
    const output = toBookingOutput(
      bookingFixture({ currency: 'BRL', totalAmount: 342000 }),
      trip,
      view as never,
      114000,
    );

    expect(output).toMatchObject({
      confirmationCode: 'HB-55120',
      end: { date: '2027-04-16', time: '11:00' },
      itineraryDays: [2, 5],
      outsideTrip: false,
      payments: { leftToPay: 114000, paid: 228000 },
      start: { date: '2027-04-13', time: '15:00' },
      total: { amount: 342000, currency: 'BRL' },
      travelers: { all: true },
    });
    expect(output).not.toHaveProperty('address');
    expect(
      toBookingOutput(
        bookingFixture({ allTravelers: false, travelerIds: ['tr-1'] }),
        trip,
        undefined,
        undefined,
      ).travelers,
    ).toEqual({ all: false, ids: ['tr-1'] });
  });
});

describe('TripBookingService', () => {
  it('SHOULD list with the totals of the non cancelled bookings', async () => {
    spies.getAll.mockResolvedValue({
      all: [
        bookingFixture({ currency: 'BRL', payAtProperty: true, totalAmount: 342000 }),
        bookingFixture({ id: 'b2', status: TripBookingStatus.TO_BOOK }),
        bookingFixture({ id: 'b3', status: TripBookingStatus.CANCELLED }),
      ],
      canWrite: true,
      items: [bookingFixture()],
      preview: [],
      trip,
    });

    const result = await setup.list('user-1', 'trip-1', {});

    expect(result.items).toHaveLength(1);
    expect(result.totals).toEqual({
      approx: false,
      count: 3,
      leftToPayBrl: 114000,
      paidBrl: 228000,
      payAtProperty: 1,
      toBook: 1,
      totalBrl: 342000,
    });
    spies.getAll.mockResolvedValue({
      all: [],
      canWrite: true,
      items: [],
      preview: [bookingFixture()],
      trip,
    });
    expect((await setup.list('user-1', 'trip-1', { summary: true })).preview).toHaveLength(1);
  });

  it('SHOULD read one booking with its payment groups', async () => {
    spies.get.mockResolvedValue({
      booking: bookingFixture({ currency: 'BRL', totalAmount: 342000 }),
      canWrite: true,
      trip,
    });
    spies.compute.mockResolvedValue({
      money: new Map(),
      payments: new Map([
        [
          'book-1',
          {
            ...view,
            lines: [
              ...view.lines,
              {
                ...view.lines[0],
                date: '2027-04-12',
                state: 'SCHEDULED',
                value: 1000,
                valueInBooking: 1000,
              },
            ],
          },
        ],
      ]),
    });

    const result = await setup.getOne('user-1', 'book-1');

    expect(result.payments).toHaveLength(1);
    expect(result.payments[0]).toMatchObject({
      canUnlink: true,
      date: '2027-04-10',
      payerName: 'Test User',
      state: 'SCHEDULED',
      value: 229000,
    });
    expect(result.item.payments.leftToPay).toBe(114000);
  });

  it('SHOULD create, update AND delete through the use cases', async () => {
    spies.create.mockResolvedValue(bookingFixture());
    spies.get.mockResolvedValue({ booking: bookingFixture(), canWrite: true, trip });

    await expect(setup.create('user-1', 'trip-1', { kind: 'LODGING' })).resolves.toMatchObject({
      item: { id: 'book-1' },
    });
    await expect(setup.update('user-1', 'book-1', { notes: 'x' })).resolves.toMatchObject({
      item: { id: 'book-1' },
    });
    spies.delete.mockResolvedValue({ storageKeys: ['k1'] });
    await setup.delete('user-1', 'book-1');
    expect(spies.removeFiles).toHaveBeenCalledWith(['k1']);

    expect(spies.create.mock.calls[0][0]).toMatchObject({
      kind: 'LODGING',
      tripId: 'trip-1',
      userId: 'user-1',
    });
    expect(spies.update.mock.calls[0][0]).toMatchObject({ id: 'book-1', notes: 'x' });
    expect(spies.delete.mock.calls[0][0]).toMatchObject({ id: 'book-1' });
  });

  it('SHOULD list the candidates, link AND unlink with the trip of the booking', async () => {
    spies.get.mockResolvedValue({ booking: bookingFixture(), canWrite: true, trip });
    spies.candidates.mockResolvedValue({
      items: [
        {
          currency: 'BRL',
          date: '2027-04-01',
          description: 'x',
          frequency: { interval: 1, unit: 'MONTH' },
          groupId: 'g1',
          groupType: 'SINGLE',
          installmentCount: 3,
          inTrip: true,
          projected: true,
          sourceName: 'Visa',
          value: 100,
        },
      ],
      nextCursor: null,
    });
    spies.link.mockResolvedValue({ addedToTrip: 1, linked: 2 });

    await expect(setup.candidates('user-1', 'book-1', { source: 'ALL' })).resolves.toMatchObject({
      items: [{ installmentCount: 3, inTrip: true, projected: true, sourceName: 'Visa' }],
    });
    await expect(
      setup.link('user-1', 'book-1', [{ groupId: 'g1', groupType: 'SINGLE' as never }]),
    ).resolves.toEqual({ addedToTrip: 1, linked: 2 });
    await setup.unlink('user-1', 'book-1', 'SINGLE' as never, 'g1');

    expect(spies.link.mock.calls[0][0]).toMatchObject({
      actorUserId: 'user-1',
      bookingId: 'book-1',
      trip: { id: 'trip-1' },
    });
    expect(spies.unlink.mock.calls[0][0]).toMatchObject({ bookingId: 'book-1', groupId: 'g1' });
  });
});
