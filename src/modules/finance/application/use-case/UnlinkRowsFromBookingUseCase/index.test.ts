import { ForbiddenException, NotFoundException } from '@nestjs/common';

import {
  accessibleOwners,
  tripGroup,
  tripInput,
  tripRepositorySpies,
} from '@finance/domain/entity/mocks/TripLink.fixture';
import { TripGroupType } from '@finance/domain/entity/TripLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { UnlinkRowsFromBookingUseCase } from './index';

const spies = tripRepositorySpies();
const setup = new UnlinkRowsFromBookingUseCase(spies as never);
const params = {
  accessibleOwners,
  actorUserId: 'user-1',
  bookingId: 'book-1',
  groupId: 'g1',
  groupType: TripGroupType.SINGLE,
  trip: tripInput,
};

beforeEach(() => {
  jest.resetAllMocks();
  spies.findGroups.mockResolvedValue([tripGroup({ bookingId: 'book-1', tripId: 'trip-1' })]);
});

describe('UnlinkRowsFromBookingUseCase', () => {
  it('SHOULD clear the booking of the group', async () => {
    await setup.execute(params);

    expect(spies.unlinkBookingGroup).toHaveBeenCalledWith('book-1', {
      groupId: 'g1',
      groupType: 'SINGLE',
    });
  });

  it('SHOULD answer 404 for a group of another booking AND 403 for another member personal row', async () => {
    spies.findGroups.mockResolvedValue([tripGroup({ bookingId: 'book-9' })]);
    await expect(setup.execute(params)).rejects.toThrow(NotFoundException);

    spies.findGroups.mockResolvedValue([
      tripGroup({ bookingId: 'book-1', owner: OwnerType.USER, ownerId: 'user-2' }),
    ]);
    await expect(setup.execute(params)).rejects.toThrow(ForbiddenException);
    expect(spies.unlinkBookingGroup).not.toHaveBeenCalled();
  });
});
