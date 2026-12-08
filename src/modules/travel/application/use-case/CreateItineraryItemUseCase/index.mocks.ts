import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  dayFixture,
  itemFixture,
  itineraryRepositorySpies,
  passLock,
} from '@travel/domain/entity/mocks/itinerary.fixture';
import { placeFixture, placeRepositorySpies } from '@travel/domain/entity/mocks/place.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { CreateItineraryItemUseCase } from './index';

export const tripSpies = tripRepositorySpies();
export const itinerarySpies = itineraryRepositorySpies();
export const placeSpies = placeRepositorySpies();
export const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
export const archivedFamily = [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }];
export { dayFixture, itemFixture, placeFixture, tripFixture };

export let setup: CreateItineraryItemUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  passLock(itinerarySpies);
  tripSpies.findById.mockResolvedValue(tripFixture());
  placeSpies.findById.mockResolvedValue(placeFixture());
  itinerarySpies.countByTrip.mockResolvedValue(0);
  itinerarySpies.listItems.mockResolvedValue([]);
  itinerarySpies.createItem.mockImplementation(async (_trip, item) =>
    itemFixture({ ...item, id: 'new', position: 0 }),
  );

  const module = await Test.createTestingModule({
    providers: [
      CreateItineraryItemUseCase,
      { provide: 'ITripRepository', useValue: tripSpies },
      { provide: 'ITripItineraryRepository', useValue: itinerarySpies },
      { provide: 'ITripPlaceRepository', useValue: placeSpies },
    ],
  }).compile();

  setup = module.get(CreateItineraryItemUseCase);
});
