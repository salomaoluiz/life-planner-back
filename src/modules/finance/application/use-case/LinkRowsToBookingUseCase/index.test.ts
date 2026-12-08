import { ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import {
  accessibleOwners,
  tripGroup,
  tripInput,
  tripRepositorySpies,
  tripRow,
} from '@finance/domain/entity/mocks/TripLink.fixture';
import { TripGroupType } from '@finance/domain/entity/TripLink';

import { LinkRowsToBookingUseCase } from './index';

const spies = tripRepositorySpies();
const setup = new LinkRowsToBookingUseCase(spies as never);
const params = {
  accessibleOwners,
  actorUserId: 'user-1',
  bookingId: 'book-1',
  items: [{ groupId: 'g1', groupType: TripGroupType.SINGLE }],
  trip: tripInput,
};

beforeEach(() => {
  jest.resetAllMocks();
  spies.findGroups.mockResolvedValue([tripGroup()]);
  spies.findRows.mockResolvedValue([]);
  spies.linkGroups.mockResolvedValue(3);
});

describe('LinkRowsToBookingUseCase', () => {
  it('SHOULD link the groups to the booking in one write AND count the ones added to the trip', async () => {
    spies.findGroups.mockResolvedValue([
      tripGroup(),
      tripGroup({ groupId: 'g2', tripId: 'trip-1' }),
    ]);

    await expect(
      setup.execute({
        ...params,
        items: [
          ...params.items,
          { groupId: 'g2', groupType: TripGroupType.SINGLE },
          { groupId: 'g1', groupType: TripGroupType.SINGLE },
        ],
      }),
    ).resolves.toEqual({ addedToTrip: 1, linked: 3 });
    expect(spies.linkGroups).toHaveBeenCalledWith('trip-1', expect.any(Array), 'book-1');
  });

  it('SHOULD refuse a transfer AND a group of another booking with the reasons', async () => {
    spies.findGroups.mockResolvedValue([
      tripGroup({ groupType: TripGroupType.TRANSFER }),
      tripGroup({ bookingId: 'b9', groupId: 'g2' }),
    ]);

    await expect(
      setup.execute({
        ...params,
        items: [
          { groupId: 'g1', groupType: TripGroupType.TRANSFER },
          { groupId: 'g2', groupType: TripGroupType.SINGLE },
        ],
      }),
    ).rejects.toMatchObject({
      response: {
        code: 'BOOKING_LINK_NOT_ALLOWED',
        items: [
          { groupId: 'g1', reason: 'TRANSFER' },
          { groupId: 'g2', reason: 'OTHER_BOOKING' },
        ],
      },
    });
    expect(spies.linkGroups).not.toHaveBeenCalled();
  });

  it('SHOULD answer 404 for an unknown group, 422 over the 20 group limit AND 409 on a race', async () => {
    spies.findGroups.mockResolvedValue([]);
    await expect(setup.execute(params)).rejects.toThrow(NotFoundException);

    spies.findGroups.mockResolvedValue([tripGroup()]);
    spies.findRows.mockResolvedValue(
      Array.from({ length: 20 }, (_, index) => tripRow({ bookingId: 'book-1', id: `r${index}` })),
    );
    await expect(setup.execute(params)).rejects.toThrow(UnprocessableEntityException);

    spies.findRows.mockResolvedValue([]);
    spies.linkGroups.mockResolvedValue(null);
    await expect(setup.execute(params)).rejects.toThrow(ConflictException);
  });
});
