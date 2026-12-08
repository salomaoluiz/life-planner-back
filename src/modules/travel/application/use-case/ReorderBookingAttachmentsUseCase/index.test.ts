import { ConflictException, NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  attachmentFixture,
  attachmentRepositorySpies,
} from '@travel/domain/entity/mocks/attachment.fixture';
import {
  bookingFixture,
  bookingRepositorySpies,
} from '@travel/domain/entity/mocks/booking.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { ReorderBookingAttachmentsUseCase } from './index';

const trips = tripRepositorySpies();
const bookings = bookingRepositorySpies();
const attachments = attachmentRepositorySpies();
const setup = new ReorderBookingAttachmentsUseCase(
  trips as never,
  bookings as never,
  attachments as never,
);
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

beforeEach(() => {
  jest.clearAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
  bookings.findById.mockResolvedValue(bookingFixture());
  attachments.listByBooking.mockResolvedValue([
    attachmentFixture({ id: 'a' }),
    attachmentFixture({ id: 'b' }),
  ]);
});

describe('ReorderBookingAttachmentsUseCase', () => {
  it('SHOULD write the new order', async () => {
    await setup.execute({ accessibleOwners: owners, bookingId: 'book-1', ids: ['b', 'a'] });

    expect(attachments.reorder).toHaveBeenCalledWith('book-1', ['b', 'a']);
  });

  it('SHOULD answer 409 ATTACHMENT_ORDER_STALE for a stale list', async () => {
    await expect(
      setup.execute({ accessibleOwners: owners, bookingId: 'book-1', ids: ['a'] }),
    ).rejects.toThrow(ConflictException);
    expect(attachments.reorder).not.toHaveBeenCalled();
  });

  it('SHOULD answer 404 AND 422 (archived)', async () => {
    await expect(
      setup.execute({
        accessibleOwners: [{ archived: true, owner: OwnerType.USER, ownerId: 'user-1' }],
        bookingId: 'book-1',
        ids: ['a', 'b'],
      }),
    ).rejects.toMatchObject({ status: 422 });

    bookings.findById.mockResolvedValue(null);
    await expect(
      setup.execute({ accessibleOwners: owners, bookingId: 'x', ids: [] }),
    ).rejects.toThrow(NotFoundException);
  });
});
