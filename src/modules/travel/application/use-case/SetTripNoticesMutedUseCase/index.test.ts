import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';

import { noticeSpies, setup, spies } from './index.mocks';

const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const input = { accessibleOwners: owners, id: 'trip-1', muted: true, userId: 'user-1' };

describe('SetTripNoticesMutedUseCase (spec 157 FR 20)', () => {
  beforeEach(() => {
    spies.findById.mockResolvedValue(tripFixture());
    noticeSpies.isMuted.mockResolvedValue(false);
  });

  it('SHOULD store the mute of the member traveler', async () => {
    await setup.execute(input);

    expect(noticeSpies.setMuted).toHaveBeenCalledWith('trip-1', 'user-1', true);
  });

  it('SHOULD answer 404 when the caller is not a member traveler or cannot read the trip', async () => {
    noticeSpies.isMuted.mockResolvedValue(null);
    await expect(setup.execute(input)).rejects.toBeInstanceOf(NotFoundException);

    spies.findById.mockResolvedValue(null);
    await expect(setup.execute(input)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('SHOULD answer 422 on a trip of an archived family', async () => {
    await expect(
      setup.execute({ ...input, accessibleOwners: [{ ...owners[0], archived: true }] }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(noticeSpies.setMuted).not.toHaveBeenCalled();
  });
  it('SHOULD refuse an idea with 422 TRIP_IS_IDEA (spec 164 FR 22)', async () => {
    spies.findById.mockResolvedValue(
      tripFixture({ endDate: undefined, startDate: undefined, status: 'IDEA' as never }),
    );

    await expect(setup.execute(input)).rejects.toMatchObject({
      response: { code: 'TRIP_IS_IDEA' },
      status: 422,
    });
    expect(noticeSpies.setMuted).not.toHaveBeenCalled();
  });
});
