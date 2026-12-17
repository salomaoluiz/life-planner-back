import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';

import { setup, spies } from './index.mocks';

const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const input = { accessibleOwners: owners, dismissed: true, id: 'trip-1', userId: 'user-1' };

beforeEach(() => {
  spies.findById.mockResolvedValue(tripFixture());
});

describe('SetHomeDismissalUseCase (spec 154 FR 16)', () => {
  it('SHOULD store the date of the dismissal and clear it on DELETE', async () => {
    await setup.execute(input);
    await setup.execute({ ...input, dismissed: false });

    expect(spies.setHomeDismissed).toHaveBeenNthCalledWith(1, 'trip-1', 'user-1', expect.any(Date));
    expect(spies.setHomeDismissed).toHaveBeenNthCalledWith(2, 'trip-1', 'user-1', null);
  });

  it('SHOULD answer 404 for a missing trip, an unreadable one or a caller who is not a member traveler', async () => {
    spies.findById.mockResolvedValueOnce(null);
    await expect(setup.execute(input)).rejects.toThrow(NotFoundException);
    await expect(setup.execute({ ...input, accessibleOwners: [] })).rejects.toThrow(
      NotFoundException,
    );
    await expect(setup.execute({ ...input, userId: 'user-9' })).rejects.toThrow(NotFoundException);
    expect(spies.setHomeDismissed).not.toHaveBeenCalled();
  });

  it('SHOULD answer 422 on an archived family', async () => {
    spies.findById.mockResolvedValue(tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }));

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

    await expect(setup.execute(input)).rejects.toMatchObject({
      response: { code: 'TRIP_IS_IDEA' },
      status: 422,
    });
    expect(spies.setHomeDismissed).not.toHaveBeenCalled();
  });
});
