import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  bookingFixture,
  bookingRepositorySpies,
} from '@travel/domain/entity/mocks/booking.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';
import { TripBookingKind, TripBookingStatus } from '@travel/domain/enum';

import { BuildBookingCalendarUseCase } from './index';

const trips = tripRepositorySpies();
const bookings = bookingRepositorySpies();
const setup = new BuildBookingCalendarUseCase(trips as never, bookings as never);
const params = {
  accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
  bookingId: 'book-1',
  locale: 'pt-BR' as const,
};

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
  bookings.findById.mockResolvedValue(bookingFixture());
});

describe('BuildBookingCalendarUseCase', () => {
  it('SHOULD return only the events of that booking', async () => {
    const { events } = await setup.execute(params);

    expect(events.map((event) => event.summary)).toEqual([
      'Check-in · Hotel Alfama Lisboa',
      'Check-out · Hotel Alfama Lisboa',
    ]);
  });

  it.each([
    bookingFixture({ kind: TripBookingKind.INSURANCE }),
    bookingFixture({ status: TripBookingStatus.CANCELLED }),
  ])('SHOULD answer 422 BOOKING_NOT_IN_CALENDAR for %#', async (booking) => {
    bookings.findById.mockResolvedValue(booking);

    await expect(setup.execute(params)).rejects.toThrow(UnprocessableEntityException);
  });

  it('SHOULD answer 404 for a missing booking or an unreadable trip', async () => {
    bookings.findById.mockResolvedValue(null);
    await expect(setup.execute(params)).rejects.toThrow(NotFoundException);

    bookings.findById.mockResolvedValue(bookingFixture());
    trips.findById.mockResolvedValue(tripFixture({ ownerId: 'user-9' }));
    await expect(setup.execute(params)).rejects.toThrow(NotFoundException);
  });
});
