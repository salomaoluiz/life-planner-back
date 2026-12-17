import { ConflictException, NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { feedFixture, feedRepositorySpies } from '@travel/domain/entity/mocks/calendar.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { CreateTripCalendarFeedUseCase } from './index';

const trips = tripRepositorySpies();
const feeds = feedRepositorySpies();
const setup = new CreateTripCalendarFeedUseCase(trips as never, feeds as never);
const params = {
  accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
  tripId: 'trip-1',
  userId: 'user-1',
};

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
  feeds.findByTripAndUser.mockResolvedValue(null);
  feeds.create.mockResolvedValue(feedFixture());
});

describe('CreateTripCalendarFeedUseCase', () => {
  it('SHOULD create with the defaults (itinerary and trip on, pt-BR)', async () => {
    await expect(setup.execute(params)).resolves.toMatchObject({ version: 1 });
    expect(feeds.create).toHaveBeenCalledWith('trip-1', 'user-1', {
      includeItinerary: true,
      includeTrip: true,
      locale: 'pt-BR',
    });
  });

  it('SHOULD keep the options sent by the app', async () => {
    await setup.execute({
      ...params,
      includeItinerary: false,
      includeTrip: false,
      locale: 'en-US',
    });

    expect(feeds.create).toHaveBeenCalledWith('trip-1', 'user-1', {
      includeItinerary: false,
      includeTrip: false,
      locale: 'en-US',
    });
  });

  it('SHOULD answer 409 CALENDAR_FEED_EXISTS WHEN the user already has a link', async () => {
    feeds.findByTripAndUser.mockResolvedValue(feedFixture());

    await expect(setup.execute(params)).rejects.toThrow(ConflictException);
    expect(feeds.create).not.toHaveBeenCalled();
  });

  it('SHOULD answer 404 for a trip the user cannot read', async () => {
    trips.findById.mockResolvedValue(tripFixture({ ownerId: 'user-9' }));

    await expect(setup.execute(params)).rejects.toThrow(NotFoundException);
  });
  it('SHOULD refuse an idea with 422 TRIP_IS_IDEA (spec 164 FR 22)', async () => {
    trips.findById.mockResolvedValue(
      tripFixture({ endDate: undefined, startDate: undefined, status: 'IDEA' as never }),
    );

    await expect(setup.execute(params)).rejects.toMatchObject({
      response: { code: 'TRIP_IS_IDEA' },
      status: 422,
    });
    expect(feeds.create).not.toHaveBeenCalled();
  });
});
