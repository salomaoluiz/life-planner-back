import { Test } from '@nestjs/testing';

import { GetTripIdeaBlockersUseCase } from '@travel/application/use-case/GetTripIdeaBlockersUseCase';
import { itineraryRepositorySpies, passLock } from '@travel/domain/entity/mocks/itinerary.fixture';
import { tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { UpdateTripUseCase } from './index';

export const spies = tripRepositorySpies();
export const itinerarySpies = itineraryRepositorySpies();
export const ideaBlockersSpies = { execute: jest.fn() };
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
  ideaBlockersSpies.execute.mockResolvedValue({ blockers: [], total: 0 });

  const module = await Test.createTestingModule({
    providers: [
      UpdateTripUseCase,
      { provide: 'ITripRepository', useValue: spies },
      { provide: 'ITripBookingRepository', useValue: bookingSpies },
      { provide: 'ITripItineraryRepository', useValue: itinerarySpies },
      { provide: GetTripIdeaBlockersUseCase, useValue: ideaBlockersSpies },
    ],
  }).compile();

  setup = module.get(UpdateTripUseCase);
});
