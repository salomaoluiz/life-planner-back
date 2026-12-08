import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  itemFixture,
  itineraryRepositorySpies,
  passLock,
} from '@travel/domain/entity/mocks/itinerary.fixture';
import { placeFixture, placeRepositorySpies } from '@travel/domain/entity/mocks/place.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { UpdateItineraryItemUseCase } from './index';

export const tripSpies = tripRepositorySpies();
export const itinerarySpies = itineraryRepositorySpies();
export const placeSpies = placeRepositorySpies();
export const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
export { itemFixture, placeFixture, tripFixture };

export let setup: UpdateItineraryItemUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  passLock(itinerarySpies);
  tripSpies.findById.mockResolvedValue(tripFixture());
  placeSpies.findById.mockResolvedValue(placeFixture());
  itinerarySpies.findItem.mockResolvedValue(itemFixture({ id: 'b', position: 1 }));
  itinerarySpies.listItems.mockResolvedValue([
    itemFixture({ id: 'a', position: 0, startTime: '09:00' }),
    itemFixture({ id: 'b', position: 1 }),
    itemFixture({ id: 'c', position: 2, startTime: '14:00' }),
    itemFixture({ day: '2027-04-15', id: 'd', position: 0 }),
  ]);
  itinerarySpies.saveItem.mockImplementation(async (id, item) => itemFixture({ ...item, id }));

  const module = await Test.createTestingModule({
    providers: [
      UpdateItineraryItemUseCase,
      { provide: 'ITripRepository', useValue: tripSpies },
      { provide: 'ITripItineraryRepository', useValue: itinerarySpies },
      { provide: 'ITripPlaceRepository', useValue: placeSpies },
    ],
  }).compile();

  setup = module.get(UpdateItineraryItemUseCase);
});
