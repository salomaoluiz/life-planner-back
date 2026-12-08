import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  bookingFixture,
  bookingRepositorySpies,
} from '@travel/domain/entity/mocks/booking.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { AssertBookingLinkableUseCase } from './index';

const trips = tripRepositorySpies();
const bookings = bookingRepositorySpies();
const setup = new AssertBookingLinkableUseCase(trips as never, bookings as never);
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
  bookings.findById.mockResolvedValue(bookingFixture());
});

describe('AssertBookingLinkableUseCase', () => {
  it('SHOULD return the booking of the trip', async () => {
    await expect(
      setup.execute({ accessibleOwners: owners, id: 'book-1', tripId: 'trip-1' }),
    ).resolves.toMatchObject({ id: 'book-1' });
  });

  it('SHOULD answer 404 BOOKING_NOT_FOUND, 422 BOOKING_TRIP_MISMATCH AND 422 for an archived family', async () => {
    await expect(
      setup.execute({ accessibleOwners: owners, id: 'book-1', tripId: 'trip-2' }),
    ).rejects.toMatchObject({ response: { code: 'BOOKING_TRIP_MISMATCH' } });
    await expect(
      setup.execute({
        accessibleOwners: [{ archived: true, owner: OwnerType.USER, ownerId: 'user-1' }],
        id: 'book-1',
        tripId: 'trip-1',
      }),
    ).rejects.toThrow(UnprocessableEntityException);

    bookings.findById.mockResolvedValue(null);
    await expect(
      setup.execute({ accessibleOwners: owners, id: 'book-1', tripId: 'trip-1' }),
    ).rejects.toThrow(NotFoundException);
  });
});
