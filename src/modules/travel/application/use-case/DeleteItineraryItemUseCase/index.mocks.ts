import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  itemFixture,
  itineraryRepositorySpies,
  passLock,
} from '@travel/domain/entity/mocks/itinerary.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { DeleteItineraryItemUseCase } from './index';

export const tripSpies = tripRepositorySpies();
export const itinerarySpies = itineraryRepositorySpies();
export const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
export const archivedFamily = [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }];
export { itemFixture, tripFixture };

export let setup: DeleteItineraryItemUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  passLock(itinerarySpies);
  tripSpies.findById.mockResolvedValue(tripFixture());
  itinerarySpies.findItem.mockResolvedValue(itemFixture({ id: 'b', position: 1 }));
  itinerarySpies.listItems.mockResolvedValue([
    itemFixture({ id: 'a', position: 0 }),
    itemFixture({ id: 'c', position: 2 }),
  ]);

  const module = await Test.createTestingModule({
    providers: [
      DeleteItineraryItemUseCase,
      { provide: 'ITripRepository', useValue: tripSpies },
      { provide: 'ITripItineraryRepository', useValue: itinerarySpies },
    ],
  }).compile();

  setup = module.get(DeleteItineraryItemUseCase);
});
