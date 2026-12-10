import { NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { feedFixture, feedRepositorySpies } from '@travel/domain/entity/mocks/calendar.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { UpdateTripCalendarFeedUseCase } from './index';

const trips = tripRepositorySpies();
const feeds = feedRepositorySpies();
const setup = new UpdateTripCalendarFeedUseCase(trips as never, feeds as never);
const params = {
  accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
  tripId: 'trip-1',
  userId: 'user-1',
};

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
  feeds.findByTripAndUser.mockResolvedValue(feedFixture());
  feeds.update.mockResolvedValue(feedFixture({ includeTrip: false }));
});

describe('UpdateTripCalendarFeedUseCase', () => {
  it('SHOULD update only the fields sent AND keep the version', async () => {
    await setup.execute({ ...params, includeTrip: false });

    expect(feeds.update).toHaveBeenCalledWith(feedFixture().id, { includeTrip: false });
    expect(feeds.rotate).not.toHaveBeenCalled();
  });

  it('SHOULD answer 404 WHEN there is no link', async () => {
    feeds.findByTripAndUser.mockResolvedValue(null);

    await expect(setup.execute({ ...params, locale: 'en-US' })).rejects.toThrow(NotFoundException);
  });
});
