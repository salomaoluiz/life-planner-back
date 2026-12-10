import { NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { feedFixture, feedRepositorySpies } from '@travel/domain/entity/mocks/calendar.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { GetTripCalendarFeedUseCase } from './index';

const trips = tripRepositorySpies();
const feeds = feedRepositorySpies();
const setup = new GetTripCalendarFeedUseCase(trips as never, feeds as never);
const params = {
  accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
  tripId: 'trip-1',
  userId: 'user-1',
};

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
});

describe('GetTripCalendarFeedUseCase', () => {
  it('SHOULD return the own link, or null without one', async () => {
    feeds.findByTripAndUser.mockResolvedValueOnce(feedFixture()).mockResolvedValueOnce(null);

    await expect(setup.execute(params)).resolves.toMatchObject({ feed: { id: feedFixture().id } });
    await expect(setup.execute(params)).resolves.toMatchObject({ feed: null });
    expect(feeds.findByTripAndUser).toHaveBeenCalledWith('trip-1', 'user-1');
  });

  it('SHOULD answer 404 for another owner trip', async () => {
    trips.findById.mockResolvedValue(tripFixture({ ownerId: 'user-9' }));

    await expect(setup.execute(params)).rejects.toThrow(NotFoundException);
  });
});
