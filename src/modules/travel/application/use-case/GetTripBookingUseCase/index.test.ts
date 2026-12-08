import { NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  bookingFixture,
  bookingRepositorySpies,
} from '@travel/domain/entity/mocks/booking.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { GetTripBookingUseCase } from './index';

const trips = tripRepositorySpies();
const bookings = bookingRepositorySpies();
const setup = new GetTripBookingUseCase(trips as never, bookings as never);
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
  bookings.findById.mockResolvedValue(bookingFixture());
});

describe('GetTripBookingUseCase', () => {
  it('SHOULD return the booking, its trip AND whether the caller can write', async () => {
    const result = await setup.execute({ accessibleOwners: owners, id: 'book-1' });

    expect(result).toMatchObject({
      booking: { id: 'book-1' },
      canWrite: true,
      trip: { id: 'trip-1' },
    });
    await expect(
      setup.execute({
        accessibleOwners: [{ archived: true, owner: OwnerType.USER, ownerId: 'user-1' }],
        id: 'book-1',
      }),
    ).resolves.toMatchObject({ canWrite: false });
  });

  it('SHOULD answer 404 for a missing booking or a trip the caller cannot read', async () => {
    trips.findById.mockResolvedValue(tripFixture({ ownerId: 'user-9' }));
    await expect(setup.execute({ accessibleOwners: owners, id: 'book-1' })).rejects.toThrow(
      NotFoundException,
    );

    bookings.findById.mockResolvedValue(null);
    await expect(setup.execute({ accessibleOwners: owners, id: 'book-1' })).rejects.toThrow(
      NotFoundException,
    );
  });
});
