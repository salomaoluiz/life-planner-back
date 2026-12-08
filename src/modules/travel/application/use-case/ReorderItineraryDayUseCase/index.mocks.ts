import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  itemFixture,
  itineraryRepositorySpies,
  passLock,
} from '@travel/domain/entity/mocks/itinerary.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { ReorderItineraryDayUseCase } from './index';

export const tripSpies = tripRepositorySpies();
export const itinerarySpies = itineraryRepositorySpies();
export const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
export { itemFixture, tripFixture };

export let setup: ReorderItineraryDayUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  passLock(itinerarySpies);
  tripSpies.findById.mockResolvedValue(tripFixture());
  itinerarySpies.listItems.mockResolvedValue([
    itemFixture({ id: 'a', position: 0 }),
    itemFixture({ id: 'b', position: 1 }),
    itemFixture({ day: '2027-04-15', id: 'z', position: 0 }),
  ]);

  const module = await Test.createTestingModule({
    providers: [
      ReorderItineraryDayUseCase,
      { provide: 'ITripRepository', useValue: tripSpies },
      { provide: 'ITripItineraryRepository', useValue: itinerarySpies },
    ],
  }).compile();

  setup = module.get(ReorderItineraryDayUseCase);
});
