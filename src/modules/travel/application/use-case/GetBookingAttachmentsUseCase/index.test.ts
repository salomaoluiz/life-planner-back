import { NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { attachmentFixture } from '@travel/domain/entity/mocks/attachment.fixture';
import { bookingFixture } from '@travel/domain/entity/mocks/booking.fixture';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';

import { attachments, bookings, setup, trips } from './index.mocks';

const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

beforeEach(() => {
  jest.clearAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
  bookings.findById.mockResolvedValue(bookingFixture());
  attachments.listByBooking.mockResolvedValue([
    attachmentFixture(),
    attachmentFixture({ extension: 'pdf', id: 'att-2', thumbKey: null }),
  ]);
});

describe('GetBookingAttachmentsUseCase', () => {
  it('SHOULD sign a thumbnail URL for images only AND report canWrite', async () => {
    const result = await setup.execute({
      accessibleOwners: owners,
      bookingId: 'book-1',
      userId: 'user-1',
    });

    expect(result.canWrite).toBe(true);
    expect(result.items[0].thumbUrl).toContain('/attachments/att-1/file?');
    expect(result.items[0].thumbUrl).toContain('variant=thumb');
    expect(result.items[1].thumbUrl).toBeUndefined();
  });

  it('SHOULD be read only for an archived family AND 404 for an unreadable booking', async () => {
    const result = await setup.execute({
      accessibleOwners: [{ archived: true, owner: OwnerType.USER, ownerId: 'user-1' }],
      bookingId: 'book-1',
      userId: 'user-1',
    });

    expect(result.canWrite).toBe(false);

    bookings.findById.mockResolvedValue(null);
    await expect(
      setup.execute({ accessibleOwners: owners, bookingId: 'x', userId: 'user-1' }),
    ).rejects.toThrow(NotFoundException);

    bookings.findById.mockResolvedValue(bookingFixture());
    await expect(
      setup.execute({ accessibleOwners: [], bookingId: 'book-1', userId: 'user-1' }),
    ).rejects.toThrow(NotFoundException);
  });
  it('SHOULD refuse an idea with 422 TRIP_IS_IDEA (spec 164 FR 22)', async () => {
    trips.findById.mockResolvedValue(
      tripFixture({ endDate: undefined, startDate: undefined, status: 'IDEA' as never }),
    );

    await expect(
      setup.execute({ accessibleOwners: owners, bookingId: 'book-1', userId: 'user-1' }),
    ).rejects.toMatchObject({
      response: { code: 'TRIP_IS_IDEA' },
      status: 422,
    });
  });
});
