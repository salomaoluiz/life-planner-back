import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  dayFixture,
  itineraryRepositorySpies,
} from '@travel/domain/entity/mocks/itinerary.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { SetItineraryDayUseCase } from './index';

export const tripSpies = tripRepositorySpies();
export const itinerarySpies = itineraryRepositorySpies();
export const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
export { dayFixture, tripFixture };

export let setup: SetItineraryDayUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  tripSpies.findById.mockResolvedValue(tripFixture());
  itinerarySpies.upsertDay.mockResolvedValue(dayFixture({ title: 'Arrival' }));

  const module = await Test.createTestingModule({
    providers: [
      SetItineraryDayUseCase,
      { provide: 'ITripRepository', useValue: tripSpies },
      { provide: 'ITripItineraryRepository', useValue: itinerarySpies },
    ],
  }).compile();

  setup = module.get(SetItineraryDayUseCase);
});
