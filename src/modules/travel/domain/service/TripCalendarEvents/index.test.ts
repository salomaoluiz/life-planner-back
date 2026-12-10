import { bookingFixture } from '@travel/domain/entity/mocks/booking.fixture';
import { dayFixture, itemFixture } from '@travel/domain/entity/mocks/itinerary.fixture';
import { categoryFixture, placeFixture } from '@travel/domain/entity/mocks/place.fixture';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import {
  TripBookingKind,
  TripBookingStatus,
  TripItineraryItemKind,
  TripPlacePriority,
  TripStatus,
} from '@travel/domain/enum';

import {
  buildBookingCalendarEvents,
  buildTripCalendarEvents,
  countTripCalendarEvents,
  TripCalendarInput,
} from './index';

const trip = tripFixture({
  endDate: '2027-04-22',
  name: 'Lisboa e Porto',
  startDate: '2027-04-14',
});

function input(overrides: Partial<TripCalendarInput> = {}): TripCalendarInput {
  return {
    bookings: [],
    categories: [],
    days: [],
    items: [],
    locale: 'en-US',
    options: { includeItinerary: true, includeTrip: false },
    places: [],
    trip,
    ...overrides,
  };
}

const flight = bookingFixture({
  confirmationCode: 'QX7LMB',
  endDate: '2027-04-14',
  endTime: '11:40',
  flightNumber: 'TP 88',
  fromPlace: 'GRU',
  id: 'flight-1',
  kind: TripBookingKind.FLIGHT,
  startDate: '2027-04-13',
  startTime: '21:40',
  title: 'Flight to Lisbon',
  toPlace: 'LIS',
});

describe('buildTripCalendarEvents bookings', () => {
  it('SHOULD turn an overnight flight into one floating event before the trip dates', () => {
    const [event] = buildTripCalendarEvents(input({ bookings: [flight] }));

    expect(event).toMatchObject({
      end: { date: '2027-04-14', time: '11:40' },
      start: { date: '2027-04-13', time: '21:40' },
      summary: '✈ GRU → LIS · TP 88',
      uid: 'booking-flight-1@life-planner',
    });
    expect(event.description).toContain('Code: QX7LMB');
    expect(event.location).toBe('GRU → LIS');
  });

  it('SHOULD split a lodging into check-in and check-out of 30 minutes', () => {
    const events = buildTripCalendarEvents(
      input({
        bookings: [
          bookingFixture({
            address: 'Rua de São Miguel 12',
            endDate: '2027-04-17',
            endTime: '11:00',
            startDate: '2027-04-14',
            startTime: '15:00',
          }),
        ],
      }),
    );

    expect(events.map((event) => event.uid)).toEqual([
      'booking-book-1-start@life-planner',
      'booking-book-1-end@life-planner',
    ]);
    expect(events[0]).toMatchObject({
      end: { date: '2027-04-14', time: '15:30' },
      summary: 'Check-in · Hotel Alfama Lisboa',
    });
    expect(events[0].description).toContain('Check-out: Sat, 17 Apr · 11:00');
    expect(events[1]).toMatchObject({
      end: { date: '2027-04-17', time: '11:30' },
      summary: 'Check-out · Hotel Alfama Lisboa',
    });
  });

  it('SHOULD use all-day short events WHEN the lodging has no times', () => {
    const [start] = buildTripCalendarEvents(
      input({ bookings: [bookingFixture({ endTime: null, startTime: null })] }),
    );

    expect(start.start).toEqual({ date: '2027-04-13' });
    expect(start.end).toEqual({ date: '2027-04-14' });
  });

  it('SHOULD leave insurance and cancelled bookings out AND refuse them for one booking', () => {
    const insurance = bookingFixture({ kind: TripBookingKind.INSURANCE });
    const cancelled = bookingFixture({ id: 'c', status: TripBookingStatus.CANCELLED });

    expect(buildTripCalendarEvents(input({ bookings: [insurance, cancelled] }))).toEqual([]);
    expect(buildBookingCalendarEvents({ booking: insurance, locale: 'en-US', trip })).toEqual([]);
  });

  it('SHOULD mark a TO_BOOK booking tentative with a prefix', () => {
    const [event] = buildTripCalendarEvents(
      input({
        bookings: [
          bookingFixture({
            endDate: null,
            id: 'dinner',
            kind: TripBookingKind.ACTIVITY,
            startDate: '2027-04-15',
            startTime: '19:00',
            status: TripBookingStatus.TO_BOOK,
            title: 'Dinner',
          }),
        ],
      }),
    );

    expect(event).toMatchObject({
      end: { date: '2027-04-15', time: '20:00' },
      status: 'TENTATIVE',
      summary: 'To book · Dinner',
    });
  });

  it('SHOULD put an end date without time in the description AND build an all-day range without start time', () => {
    const [timed] = buildTripCalendarEvents(
      input({
        bookings: [
          bookingFixture({
            endDate: '2027-04-16',
            endTime: null,
            kind: TripBookingKind.TRANSPORT,
            startTime: '08:00',
          }),
        ],
      }),
    );
    const [allDay] = buildTripCalendarEvents(
      input({
        bookings: [
          bookingFixture({
            endDate: '2027-04-16',
            kind: TripBookingKind.ACTIVITY,
            startDate: '2027-04-14',
            startTime: null,
          }),
        ],
      }),
    );

    expect(timed.end).toEqual({ date: '2027-04-13', time: '09:00' });
    expect(timed.description).toContain('Arrival: Fri, 16 Apr');
    expect(allDay).toMatchObject({ end: { date: '2027-04-17' }, start: { date: '2027-04-14' } });
  });

  it('SHOULD never leak amounts, currency or payments', () => {
    const events = buildTripCalendarEvents(
      input({
        bookings: [bookingFixture({ currency: 'EUR', notes: 'Late arrival', totalAmount: 123456 })],
      }),
    );
    const text = JSON.stringify(events);

    expect(text).not.toMatch(/123456|EUR|Paid|Left to pay/);
    expect(text).toContain('Late arrival');
  });

  it('SHOULD list the selected travelers by name', () => {
    const [event] = buildTripCalendarEvents(
      input({
        bookings: [
          bookingFixture({
            allTravelers: false,
            kind: TripBookingKind.ACTIVITY,
            travelerIds: ['tr-1', 'tr-2'],
          }),
        ],
      }),
    );

    expect(event.description).toContain('Travelers: Test User, Guest One');
  });
});

describe('buildTripCalendarEvents itinerary', () => {
  const torre = placeFixture({
    address: 'Av. Brasília',
    categoryId: 'cat-1',
    destinationId: 'dest-1',
    id: 'p1',
    name: 'Torre de Belém',
    openingHours: '10:00-18:00',
    priority: TripPlacePriority.MUST,
  });
  const pasteis = placeFixture({ id: 'p2', name: 'Pastéis de Belém' });
  const items = [
    itemFixture({
      day: '2027-04-15',
      endTime: '12:00',
      id: 'i1',
      kind: TripItineraryItemKind.PLACE,
      placeId: 'p1',
      position: 0,
      startTime: '10:00',
      title: null,
    }),
    itemFixture({
      day: '2027-04-15',
      id: 'i2',
      kind: TripItineraryItemKind.PLACE,
      placeId: 'p2',
      position: 1,
      startTime: '13:00',
      title: null,
    }),
    itemFixture({
      day: '2027-04-15',
      id: 'i3',
      kind: TripItineraryItemKind.PLACE,
      placeId: 'p2',
      position: 2,
      title: null,
    }),
    itemFixture({ day: '2027-04-15', id: 'i4', position: 3, title: 'buy the Lisboa Card' }),
  ];

  it('SHOULD build timed events and one all-day event for the untimed items', () => {
    const events = buildTripCalendarEvents(
      input({
        categories: [categoryFixture()],
        days: [dayFixture({ date: '2027-04-15', destinationId: 'dest-1' })],
        items,
        places: [torre, pasteis],
      }),
    );

    expect(events.map((event) => event.summary)).toEqual([
      'Itinerary · Day 2 · Lisbon',
      'Torre de Belém',
      'Pastéis de Belém',
    ]);
    expect(events[0].description).toBe('• Pastéis de Belém\n• Note: buy the Lisboa Card');
    expect(events[1]).toMatchObject({
      end: { date: '2027-04-15', time: '12:00' },
      location: 'Av. Brasília',
    });
    expect(events[1].description).toContain('Food\nMust see\n10:00-18:00');
    expect(events[2].end).toEqual({ date: '2027-04-15', time: '14:00' });
    expect(events[1].url).toContain('google.com/maps');
  });

  it('SHOULD skip booking items, items outside the dates AND honor the option', () => {
    const outside = itemFixture({ day: '2027-05-30', id: 'out', startTime: '10:00' });
    const booked = itemFixture({ id: 'b', kind: TripItineraryItemKind.BOOKING });

    expect(buildTripCalendarEvents(input({ items: [outside, booked] }))).toEqual([]);
    expect(
      buildTripCalendarEvents(
        input({
          items,
          options: { includeItinerary: false, includeTrip: false },
          places: [torre, pasteis],
        }),
      ),
    ).toEqual([]);
  });

  it('SHOULD label the day in Portuguese', () => {
    const [event] = buildTripCalendarEvents(
      input({
        days: [dayFixture({ date: '2027-04-15', title: 'Belém' })],
        items: [itemFixture({ day: '2027-04-15' })],
        locale: 'pt-BR',
      }),
    );

    expect(event.summary).toBe('Roteiro · Dia 2 · Belém');
    expect(event.description).toBe('• Nota: Check-in');
  });
});

describe('buildTripCalendarEvents trip', () => {
  it('SHOULD add the trip as an all-day event WHEN the option is on', () => {
    const [event] = buildTripCalendarEvents(
      input({ options: { includeItinerary: false, includeTrip: true } }),
    );

    expect(event).toMatchObject({
      description: 'Trip · Lisbon, Porto · Life Planner',
      end: { date: '2027-04-23' },
      start: { date: '2027-04-14' },
      summary: 'Lisboa e Porto',
      uid: 'trip-trip-1@life-planner',
    });
  });

  it('SHOULD keep only the cancelled trip event for a cancelled trip', () => {
    const events = buildTripCalendarEvents(
      input({
        bookings: [flight],
        options: { includeItinerary: true, includeTrip: false },
        trip: { ...trip, status: TripStatus.CANCELLED },
      }),
    );

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ status: 'CANCELLED', summary: 'Cancelled · Lisboa e Porto' });
  });

  it('SHOULD count the events AND cut them by date to the maximum', () => {
    const many = input({
      bookings: [
        flight,
        bookingFixture({ id: 'x', kind: TripBookingKind.ACTIVITY, startDate: '2027-04-20' }),
      ],
    });

    expect(countTripCalendarEvents(many)).toBe(2);
    expect(buildTripCalendarEvents({ ...many, maxEvents: 1 })[0].uid).toBe(
      'booking-flight-1@life-planner',
    );
  });

  it('SHOULD build 800 events fast', () => {
    const items = Array.from({ length: 600 }, (_, index) =>
      itemFixture({ day: '2027-04-15', id: `i${index}`, position: index, startTime: '10:00' }),
    );
    const bookings = Array.from({ length: 200 }, (_, index) => bookingFixture({ id: `b${index}` }));
    const started = Date.now();

    buildTripCalendarEvents(input({ bookings, items, maxEvents: 5000 }));

    expect(Date.now() - started).toBeLessThan(200);
  });
});
