import { syncBookingItinerary } from '@travel/application/service/BookingItinerarySync';
import { TripBookingEntity } from '@travel/domain/entity/TripBookingEntity';
import { TripItineraryItemEntity } from '@travel/domain/entity/TripItineraryItemEntity';
import {
  TripBookingEvent,
  TripBookingKind,
  TripBookingStatus,
  TripItineraryItemKind,
} from '@travel/domain/enum';

const trip = { endDate: '2027-04-22', id: 'trip-1', startDate: '2027-04-14' };

function booking(overrides: Partial<TripBookingEntity> = {}): TripBookingEntity {
  return {
    address: null,
    allTravelers: true,
    confirmationCode: null,
    createdAt: new Date(),
    currency: null,
    destinationId: null,
    endDate: '2027-04-17',
    endTime: '11:00',
    flightNumber: null,
    fromPlace: null,
    id: 'b1',
    kind: TripBookingKind.LODGING,
    notes: null,
    payAtProperty: false,
    phone: null,
    startDate: '2027-04-14',
    startTime: '15:00',
    status: TripBookingStatus.CONFIRMED,
    supplier: null,
    title: 'Hotel',
    toPlace: null,
    totalAmount: null,
    travelerIds: [],
    tripId: 'trip-1',
    url: null,
    ...overrides,
  };
}
function bookingItem(
  id: string,
  day: string,
  event: TripBookingEvent,
  position: number,
  startTime: null | string,
): TripItineraryItemEntity {
  return {
    bookingEvent: event,
    bookingId: 'b1',
    day,
    endTime: null,
    id,
    kind: TripItineraryItemKind.BOOKING,
    notes: null,
    placeId: null,
    position,
    startTime,
    title: null,
    tripId: 'trip-1',
  };
}
function repos(bookings: TripBookingEntity[], items: TripItineraryItemEntity[]) {
  const created: TripItineraryItemEntity[] = [];
  const itinerary = {
    createBookingItem: jest.fn(
      async (
        _t: string,
        item: {
          bookingEvent: TripBookingEvent;
          bookingId: string;
          day: string;
          startTime: null | string;
        },
      ) => {
        const entity = bookingItem(
          `new-${created.length}`,
          item.day,
          item.bookingEvent,
          0,
          item.startTime,
        );

        created.push(entity);
        items.push(entity);

        return entity;
      },
    ),
    deleteItems: jest.fn(async (ids: string[]) => {
      ids.forEach((id) =>
        items.splice(
          items.findIndex((item) => item.id === id),
          1,
        ),
      );
    }),
    listItems: jest.fn(async () => items),
    moveBookingItem: jest.fn(async (id: string, day: string, startTime: null | string) => {
      const item = items.find((entry) => entry.id === id);

      if (item) {
        item.day = day;
        item.startTime = startTime;
      }

      return item;
    }),
    setOrder: jest.fn(),
  };

  return { bookings: { listByTrip: jest.fn(async () => bookings) }, itinerary } as never;
}

describe('syncBookingItinerary', () => {
  it('creates check-in and check-out items', async () => {
    const deps = repos([booking()], []);

    await syncBookingItinerary(deps, trip, 'user-1');

    expect(
      (deps as never as { itinerary: { createBookingItem: jest.Mock } }).itinerary
        .createBookingItem,
    ).toHaveBeenCalledTimes(2);
  });

  it('does nothing when the items already match', async () => {
    const items = [
      bookingItem('i1', '2027-04-14', TripBookingEvent.START, 0, '15:00'),
      bookingItem('i2', '2027-04-17', TripBookingEvent.END, 0, '11:00'),
    ];
    const deps = repos([booking()], items) as unknown as { itinerary: { setOrder: jest.Mock } };

    await syncBookingItinerary(deps as never, trip, 'user-1');

    expect(deps.itinerary.setOrder).not.toHaveBeenCalled();
  });

  it('removes the items of a cancelled booking and of events outside the trip', async () => {
    const items = [
      bookingItem('i1', '2027-04-14', TripBookingEvent.START, 0, '15:00'),
      bookingItem('i2', '2027-04-17', TripBookingEvent.END, 0, '11:00'),
    ];
    const cancelled = repos(
      [booking({ status: TripBookingStatus.CANCELLED })],
      [...items],
    ) as unknown as { itinerary: { deleteItems: jest.Mock } };

    await syncBookingItinerary(cancelled as never, trip, null);
    expect(cancelled.itinerary.deleteItems).toHaveBeenCalledWith(['i1', 'i2']);

    const shorter = repos([booking()], [...items]) as unknown as {
      itinerary: { deleteItems: jest.Mock };
    };

    await syncBookingItinerary(shorter as never, { ...trip, endDate: '2027-04-15' }, null);
    expect(shorter.itinerary.deleteItems).toHaveBeenCalledWith(['i2']);
  });

  it('moves an item whose time changed and places it by time', async () => {
    const items = [
      bookingItem('i1', '2027-04-14', TripBookingEvent.START, 0, '15:00'),
      bookingItem('i2', '2027-04-17', TripBookingEvent.END, 0, '11:00'),
    ];
    const deps = repos([booking({ startTime: '16:00' })], items) as unknown as {
      itinerary: { moveBookingItem: jest.Mock };
    };

    await syncBookingItinerary(deps as never, trip, null);

    expect(deps.itinerary.moveBookingItem).toHaveBeenCalledWith('i1', '2027-04-14', '16:00');
  });
});
