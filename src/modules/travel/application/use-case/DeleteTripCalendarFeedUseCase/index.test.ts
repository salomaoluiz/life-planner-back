import { NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { feedRepositorySpies } from '@travel/domain/entity/mocks/calendar.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { DeleteTripCalendarFeedUseCase } from './index';

const trips = tripRepositorySpies();
const feeds = feedRepositorySpies();
const setup = new DeleteTripCalendarFeedUseCase(trips as never, feeds as never);
const params = {
  accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
  tripId: 'trip-1',
  userId: 'user-1',
};

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
});

describe('DeleteTripCalendarFeedUseCase', () => {
  it('SHOULD delete the own link of the trip', async () => {
    await setup.execute(params);

    expect(feeds.delete).toHaveBeenCalledWith('trip-1', 'user-1');
  });

  it('SHOULD answer 404 for a trip the user cannot read', async () => {
    trips.findById.mockResolvedValue(tripFixture({ ownerId: 'user-9' }));

    await expect(setup.execute(params)).rejects.toThrow(NotFoundException);
    expect(feeds.delete).not.toHaveBeenCalled();
  });
});
