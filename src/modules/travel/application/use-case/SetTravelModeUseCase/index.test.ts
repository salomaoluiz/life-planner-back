import {
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { TripStatus } from '@travel/domain/enum';

import { setup, spies } from './index.mocks';

const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const input = { accessibleOwners: owners, enabled: false, id: 'trip-1', userId: 'user-1' };

beforeEach(() => {
  spies.findById.mockResolvedValue(tripFixture({ status: TripStatus.IN_PROGRESS }));
});

async function codeOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return (error as { getResponse: () => { code?: string } }).getResponse().code;
  }

  return undefined;
}

describe('SetTravelModeUseCase (spec 145 FR 2, 8)', () => {
  it('SHOULD turn the mode off (the stored flag is the opposite of enabled) and back on', async () => {
    await setup.execute(input);
    await setup.execute({ ...input, enabled: true });

    expect(spies.setTravelModeOff).toHaveBeenNthCalledWith(1, 'trip-1', 'user-1', true);
    expect(spies.setTravelModeOff).toHaveBeenNthCalledWith(2, 'trip-1', 'user-1', false);
  });

  it('SHOULD answer 404 for a trip the caller cannot read', async () => {
    spies.findById.mockResolvedValue(null);

    await expect(setup.execute(input)).rejects.toThrow(NotFoundException);
    await expect(setup.execute({ ...input, accessibleOwners: [] })).rejects.toThrow(
      NotFoundException,
    );
  });

  it('SHOULD answer 403 WHEN the caller is not a member traveler', async () => {
    await expect(setup.execute({ ...input, userId: 'user-9' })).rejects.toThrow(ForbiddenException);
    expect(spies.setTravelModeOff).not.toHaveBeenCalled();
  });

  it('SHOULD answer 422 TRIP_NOT_IN_PROGRESS for any other status', async () => {
    spies.findById.mockResolvedValue(tripFixture({ status: TripStatus.PLANNING }));

    expect(await codeOf(setup.execute(input))).toBe('TRIP_NOT_IN_PROGRESS');
    expect(spies.setTravelModeOff).not.toHaveBeenCalled();
  });

  it('SHOULD answer 422 on an archived family', async () => {
    spies.findById.mockResolvedValue(
      tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1', status: TripStatus.IN_PROGRESS }),
    );

    await expect(
      setup.execute({
        ...input,
        accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
      }),
    ).rejects.toThrow(UnprocessableEntityException);
  });
  it('SHOULD refuse an idea with 422 TRIP_IS_IDEA (spec 164 FR 22)', async () => {
    spies.findById.mockResolvedValue(
      tripFixture({ endDate: undefined, startDate: undefined, status: 'IDEA' as never }),
    );

    expect(await codeOf(setup.execute(input))).toBe('TRIP_IS_IDEA');
    expect(spies.setTravelModeOff).not.toHaveBeenCalled();
  });
});
