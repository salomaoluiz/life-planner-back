import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { itineraryRepositorySpies } from '@travel/domain/entity/mocks/itinerary.fixture';
import {
  categoryFixture,
  categoryRepositorySpies,
  placeFixture,
  placeRepositorySpies,
  visitedFixture,
} from '@travel/domain/entity/mocks/place.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { ListTripPlacesUseCase } from './index';

export const tripSpies = tripRepositorySpies();
export const placeSpies = placeRepositorySpies();
export const categorySpies = categoryRepositorySpies();
export const itinerarySpies = itineraryRepositorySpies();
export const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
export const archivedFamily = [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }];
export { categoryFixture, placeFixture, tripFixture, visitedFixture };
export { itemFixture } from '@travel/domain/entity/mocks/itinerary.fixture';

export let setup: ListTripPlacesUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  tripSpies.findById.mockResolvedValue(tripFixture());
  placeSpies.findById.mockResolvedValue(placeFixture());
  itinerarySpies.listItems.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      ListTripPlacesUseCase,
      { provide: 'ITripRepository', useValue: tripSpies },
      { provide: 'ITripPlaceRepository', useValue: placeSpies },
      { provide: 'ITripPlaceCategoryRepository', useValue: categorySpies },
      { provide: 'ITripItineraryRepository', useValue: itinerarySpies },
    ],
  }).compile();

  setup = module.get(ListTripPlacesUseCase);
});
