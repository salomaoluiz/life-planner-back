import { Test } from '@nestjs/testing';

import { itineraryRepositorySpies, passLock } from '@travel/domain/entity/mocks/itinerary.fixture';
import { tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { UpdateTripUseCase } from './index';

export const spies = tripRepositorySpies();
export const itinerarySpies = itineraryRepositorySpies();
export const bookingSpies = {
  countByTrip: jest.fn(),
  create: jest.fn(),
  delete: jest.fn(),
  findById: jest.fn(),
  listByTrip: jest.fn(),
  save: jest.fn(),
};

export let setup: UpdateTripUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  passLock(itinerarySpies);
  bookingSpies.listByTrip.mockResolvedValue([]);
  itinerarySpies.listItems.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      UpdateTripUseCase,
      { provide: 'ITripRepository', useValue: spies },
      { provide: 'ITripBookingRepository', useValue: bookingSpies },
      { provide: 'ITripItineraryRepository', useValue: itinerarySpies },
    ],
  }).compile();

  setup = module.get(UpdateTripUseCase);
});
