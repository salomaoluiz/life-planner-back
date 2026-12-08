import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  bookingFixture,
  bookingRepositorySpies,
} from '@travel/domain/entity/mocks/booking.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { DeleteTripBookingUseCase } from './index';

const trips = tripRepositorySpies();
const bookings = bookingRepositorySpies();
const setup = new DeleteTripBookingUseCase(trips as never, bookings as never);
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
  bookings.findById.mockResolvedValue(bookingFixture());
});

describe('DeleteTripBookingUseCase', () => {
  it('SHOULD delete the booking of a writable trip', async () => {
    bookings.delete.mockResolvedValue(['k1', 'k1.thumb.webp']);

    await expect(setup.execute({ accessibleOwners: owners, id: 'book-1' })).resolves.toEqual({
      storageKeys: ['k1', 'k1.thumb.webp'],
    });

    expect(bookings.delete).toHaveBeenCalledWith('book-1');
  });

  it('SHOULD answer 404 for a missing booking AND 422 for an archived family', async () => {
    await expect(
      setup.execute({
        accessibleOwners: [{ archived: true, owner: OwnerType.USER, ownerId: 'user-1' }],
        id: 'book-1',
      }),
    ).rejects.toThrow(UnprocessableEntityException);

    bookings.findById.mockResolvedValue(null);
    await expect(setup.execute({ accessibleOwners: owners, id: 'book-1' })).rejects.toThrow(
      NotFoundException,
    );
  });
});
