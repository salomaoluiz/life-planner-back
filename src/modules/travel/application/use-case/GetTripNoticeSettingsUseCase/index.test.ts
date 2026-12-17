import { NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import {
  noticeBookingFixture,
  noticeTripFixture,
} from '@travel/domain/entity/mocks/tripNotice.fixture';

import { noticeSpies, setup, spies } from './index.mocks';

const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const input = { accessibleOwners: owners, id: 'trip-1', userId: 'user-1' };

describe('GetTripNoticeSettingsUseCase (spec 157 FR 21)', () => {
  it('SHOULD give the mute, the trip and its bookings to a member traveler', async () => {
    spies.findById.mockResolvedValue(tripFixture());
    noticeSpies.isMuted.mockResolvedValue(true);
    noticeSpies.findData.mockResolvedValue({
      bookings: [noticeBookingFixture(), noticeBookingFixture({ id: 'other', tripId: 'trip-2' })],
      checklist: [],
      trips: [noticeTripFixture()],
    });

    const result = await setup.execute(input);

    expect(result.muted).toBe(true);
    expect(result.readOnly).toBe(false);
    expect(result.bookings.map((booking) => booking.id)).toEqual(['booking-1']);
  });

  it('SHOULD answer 404 for a trip the caller cannot read and for a non traveler', async () => {
    spies.findById.mockResolvedValue(null);
    await expect(setup.execute(input)).rejects.toBeInstanceOf(NotFoundException);

    spies.findById.mockResolvedValue(tripFixture());
    noticeSpies.isMuted.mockResolvedValue(null);
    await expect(setup.execute(input)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('SHOULD fall back to the trip travelers when the trip is not a candidate any more', async () => {
    spies.findById.mockResolvedValue(tripFixture());
    noticeSpies.isMuted.mockResolvedValue(false);
    noticeSpies.findData.mockResolvedValue({ bookings: [], checklist: [], trips: [] });

    const result = await setup.execute(input);

    expect(result.trip.id).toBe('trip-1');
  });
  it('SHOULD refuse an idea with 422 TRIP_IS_IDEA (spec 164 FR 22)', async () => {
    spies.findById.mockResolvedValue(
      tripFixture({ endDate: undefined, startDate: undefined, status: 'IDEA' as never }),
    );

    await expect(setup.execute(input)).rejects.toMatchObject({
      response: { code: 'TRIP_IS_IDEA' },
      status: 422,
    });
  });
});
