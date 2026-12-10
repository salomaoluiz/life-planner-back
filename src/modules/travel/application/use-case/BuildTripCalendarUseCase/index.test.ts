import { NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  bookingFixture,
  bookingRepositorySpies,
} from '@travel/domain/entity/mocks/booking.fixture';
import {
  itemFixture,
  itineraryRepositorySpies,
} from '@travel/domain/entity/mocks/itinerary.fixture';
import {
  categoryFixture,
  categoryRepositorySpies,
  placeFixture,
  placeRepositorySpies,
} from '@travel/domain/entity/mocks/place.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';
import { TripItineraryItemKind } from '@travel/domain/enum';

import { BuildTripCalendarUseCase } from './index';

const trips = tripRepositorySpies();
const bookings = bookingRepositorySpies();
const itinerary = itineraryRepositorySpies();
const places = placeRepositorySpies();
const categories = categoryRepositorySpies();
const setup = new BuildTripCalendarUseCase(
  trips as never,
  bookings as never,
  itinerary as never,
  places as never,
  categories as never,
);
const params = {
  accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
  includeItinerary: true,
  includeTrip: true,
  locale: 'en-US' as const,
  tripId: 'trip-1',
};

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
  bookings.listByTrip.mockResolvedValue([bookingFixture()]);
  itinerary.listItems.mockResolvedValue([
    itemFixture({
      day: '2027-04-13',
      kind: TripItineraryItemKind.PLACE,
      placeId: 'place-1',
      startTime: '10:00',
      title: null,
    }),
  ]);
  itinerary.listDays.mockResolvedValue([]);
  places.listByTrip.mockResolvedValue([placeFixture({ categoryId: 'cat-1' })]);
  categories.findByIds.mockResolvedValue([categoryFixture()]);
});

describe('BuildTripCalendarUseCase', () => {
  it('SHOULD build bookings, itinerary and the trip event', async () => {
    const { events, trip } = await setup.execute(params);

    expect(trip.id).toBe('trip-1');
    expect(events.map((event) => event.uid)).toEqual([
      'trip-trip-1@life-planner',
      'itinerary-item-1@life-planner',
      'booking-book-1-start@life-planner',
      'booking-book-1-end@life-planner',
    ]);
    expect(categories.findByIds).toHaveBeenCalledWith(['cat-1']);
  });

  it('SHOULD skip the itinerary reads WHEN the option is off', async () => {
    const { events } = await setup.execute({
      ...params,
      includeItinerary: false,
      includeTrip: false,
    });

    expect(events).toHaveLength(2);
    expect(itinerary.listItems).not.toHaveBeenCalled();
    expect(places.listByTrip).not.toHaveBeenCalled();
    expect(categories.findByIds).not.toHaveBeenCalled();
  });

  it('SHOULD cut the events to maxEvents', async () => {
    await expect(setup.execute({ ...params, maxEvents: 1 })).resolves.toMatchObject({
      events: [expect.anything()],
    });
  });

  it('SHOULD answer 404 for a trip the user cannot read', async () => {
    trips.findById.mockResolvedValue(tripFixture({ ownerId: 'user-9' }));

    await expect(setup.execute(params)).rejects.toThrow(NotFoundException);
  });
});
