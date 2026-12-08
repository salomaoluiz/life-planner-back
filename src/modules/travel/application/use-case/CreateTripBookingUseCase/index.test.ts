import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  bookingFixture,
  bookingRepositorySpies,
} from '@travel/domain/entity/mocks/booking.fixture';
import { itineraryRepositorySpies, passLock } from '@travel/domain/entity/mocks/itinerary.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';
import { TripBookingKind } from '@travel/domain/enum';

import { CreateTripBookingUseCase } from './index';

const trips = tripRepositorySpies();
const bookings = bookingRepositorySpies();
const itinerary = itineraryRepositorySpies();
const setup = new CreateTripBookingUseCase(trips as never, bookings as never, itinerary as never);
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const base = {
  accessibleOwners: owners,
  end: { date: '2027-04-16', time: '11:00' },
  kind: TripBookingKind.LODGING,
  start: { date: '2027-04-13', time: '15:00' },
  title: 'Hotel Alfama Lisboa',
  tripId: 'trip-1',
  userId: 'user-1',
};

beforeEach(() => {
  jest.resetAllMocks();
  passLock(itinerary);
  trips.findById.mockResolvedValue(tripFixture());
  bookings.countByTrip.mockResolvedValue(0);
  bookings.create.mockResolvedValue(bookingFixture());
  bookings.listByTrip.mockResolvedValue([bookingFixture()]);
  itinerary.listItems.mockResolvedValue([]);
  itinerary.createBookingItem.mockImplementation(async () => ({
    day: '2027-04-13',
    id: 'item-1',
    startTime: null,
  }));
});

describe('CreateTripBookingUseCase', () => {
  it('SHOULD create the booking AND its check-in and check-out items under the lock', async () => {
    await expect(setup.execute(base)).resolves.toMatchObject({ id: 'book-1' });

    expect(bookings.create).toHaveBeenCalledWith(
      'trip-1',
      expect.objectContaining({
        endDate: '2027-04-16',
        kind: 'LODGING',
        startDate: '2027-04-13',
        status: 'CONFIRMED',
      }),
      'user-1',
    );
    expect(itinerary.createBookingItem).toHaveBeenCalledTimes(2);
  });

  it('SHOULD refuse invalid dates, URLs, destinations, currencies and travelers', async () => {
    await expect(setup.execute({ ...base, end: { date: '2027-04-12' } })).rejects.toMatchObject({
      response: { code: 'BOOKING_DATES_INVALID' },
    });
    await expect(setup.execute({ ...base, url: 'ftp://x' })).rejects.toMatchObject({
      response: { code: 'BOOKING_URL_INVALID' },
    });
    await expect(setup.execute({ ...base, destinationId: 'nope' })).rejects.toMatchObject({
      response: { code: 'BOOKING_DESTINATION_INVALID' },
    });
    await expect(
      setup.execute({ ...base, total: { amount: 100, currency: 'USD' } }),
    ).rejects.toMatchObject({ response: { code: 'BOOKING_CURRENCY_INVALID' } });
    await expect(
      setup.execute({ ...base, travelers: { all: false, ids: ['other'] } }),
    ).rejects.toMatchObject({ response: { code: 'BOOKING_TRAVELERS_INVALID' } });
    expect(bookings.create).not.toHaveBeenCalled();
  });

  it('SHOULD reject fields the type does not use with 400', async () => {
    await expect(setup.execute({ ...base, flightNumber: 'TP 88' })).rejects.toThrow(
      'Fields not used by LODGING',
    );
  });

  it('SHOULD refuse the 201st booking, an unreadable trip and an archived family', async () => {
    bookings.countByTrip.mockResolvedValue(200);
    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'BOOKING_TRIP_LIMIT' },
    });

    trips.findById.mockResolvedValue(null);
    await expect(setup.execute(base)).rejects.toThrow(NotFoundException);

    trips.findById.mockResolvedValue(tripFixture());
    await expect(
      setup.execute({
        ...base,
        accessibleOwners: [{ archived: true, owner: OwnerType.USER, ownerId: 'user-1' }],
      }),
    ).rejects.toThrow(UnprocessableEntityException);
  });
});
