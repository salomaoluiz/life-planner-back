import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  dayFixture,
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

import { GetTripItineraryUseCase } from './index';

export const tripSpies = tripRepositorySpies();
export const itinerarySpies = itineraryRepositorySpies();
export const placeSpies = placeRepositorySpies();
export const categorySpies = categoryRepositorySpies();
export const bookingSpies = { listByTrip: jest.fn() };
export const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
export const archivedFamily = [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }];
export { categoryFixture, dayFixture, itemFixture, placeFixture, tripFixture };

export let setup: GetTripItineraryUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  tripSpies.findById.mockResolvedValue(tripFixture());
  itinerarySpies.listDays.mockResolvedValue([]);
  itinerarySpies.listItems.mockResolvedValue([]);
  placeSpies.listByTrip.mockResolvedValue([]);
  bookingSpies.listByTrip.mockResolvedValue([]);
  categorySpies.findByIds.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      GetTripItineraryUseCase,
      { provide: 'ITripRepository', useValue: tripSpies },
      { provide: 'ITripItineraryRepository', useValue: itinerarySpies },
      { provide: 'ITripPlaceRepository', useValue: placeSpies },
      { provide: 'ITripBookingRepository', useValue: bookingSpies },
      { provide: 'ITripPlaceCategoryRepository', useValue: categorySpies },
    ],
  }).compile();

  setup = module.get(GetTripItineraryUseCase);
});
