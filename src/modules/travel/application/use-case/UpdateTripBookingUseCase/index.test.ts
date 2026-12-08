import { BadRequestException, NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  bookingFixture,
  bookingRepositorySpies,
} from '@travel/domain/entity/mocks/booking.fixture';
import { itineraryRepositorySpies, passLock } from '@travel/domain/entity/mocks/itinerary.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';
import { TripBookingKind } from '@travel/domain/enum';

import { UpdateTripBookingUseCase } from './index';

const trips = tripRepositorySpies();
const bookings = bookingRepositorySpies();
const itinerary = itineraryRepositorySpies();
const setup = new UpdateTripBookingUseCase(trips as never, bookings as never, itinerary as never);
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

beforeEach(() => {
  jest.resetAllMocks();
  passLock(itinerary);
  trips.findById.mockResolvedValue(tripFixture());
  bookings.findById.mockResolvedValue(bookingFixture());
  bookings.save.mockImplementation(async (_id, write) => bookingFixture(write));
  bookings.listByTrip.mockResolvedValue([]);
  itinerary.listItems.mockResolvedValue([]);
});

describe('UpdateTripBookingUseCase', () => {
  it('SHOULD merge the sent fields over the stored ones AND sync the itinerary', async () => {
    await setup.execute({
      accessibleOwners: owners,
      id: 'book-1',
      notes: 'Late arrival',
      status: 'CANCELLED' as never,
    });

    expect(bookings.save).toHaveBeenCalledWith(
      'book-1',
      expect.objectContaining({
        notes: 'Late arrival',
        startDate: '2027-04-13',
        status: 'CANCELLED',
        title: 'Hotel Alfama Lisboa',
      }),
    );
    expect(bookings.listByTrip).toHaveBeenCalled();
  });

  it('SHOULD clear an optional field with null AND set a total with its currency', async () => {
    bookings.findById.mockResolvedValue(bookingFixture({ confirmationCode: 'X' }));

    await setup.execute({
      accessibleOwners: owners,
      confirmationCode: null,
      id: 'book-1',
      total: { amount: 342000, currency: 'BRL' },
    });

    expect(bookings.save).toHaveBeenCalledWith(
      'book-1',
      expect.objectContaining({ confirmationCode: null, currency: 'BRL', totalAmount: 342000 }),
    );
  });

  it('SHOULD refuse a type change, a missing booking and a bad end date', async () => {
    await expect(
      setup.execute({ accessibleOwners: owners, id: 'book-1', kind: TripBookingKind.FLIGHT }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      setup.execute({ accessibleOwners: owners, end: null, id: 'book-1' }),
    ).rejects.toMatchObject({ response: { code: 'BOOKING_DATES_INVALID' } });

    bookings.findById.mockResolvedValue(null);
    await expect(setup.execute({ accessibleOwners: owners, id: 'book-1' })).rejects.toThrow(
      NotFoundException,
    );
  });
});
