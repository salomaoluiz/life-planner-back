import { NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { feedFixture, feedRepositorySpies } from '@travel/domain/entity/mocks/calendar.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { RotateTripCalendarFeedUseCase } from './index';

const trips = tripRepositorySpies();
const feeds = feedRepositorySpies();
const setup = new RotateTripCalendarFeedUseCase(trips as never, feeds as never);
const params = {
  accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
  tripId: 'trip-1',
  userId: 'user-1',
};

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
});

describe('RotateTripCalendarFeedUseCase', () => {
  it('SHOULD bump the version of the own link', async () => {
    feeds.findByTripAndUser.mockResolvedValue(feedFixture());
    feeds.rotate.mockResolvedValue(feedFixture({ version: 2 }));

    await expect(setup.execute(params)).resolves.toMatchObject({ version: 2 });
    expect(feeds.rotate).toHaveBeenCalledWith(feedFixture().id);
  });

  it('SHOULD answer 404 WHEN there is no link', async () => {
    feeds.findByTripAndUser.mockResolvedValue(null);

    await expect(setup.execute(params)).rejects.toThrow(NotFoundException);
  });
});
