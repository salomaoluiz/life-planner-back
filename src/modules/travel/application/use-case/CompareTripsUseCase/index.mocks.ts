import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { CompareTripsUseCase } from './index';

export const spies = tripRepositorySpies();
export const budgetSpies = {
  delete: jest.fn(),
  findByTripId: jest.fn(),
  findByTripIds: jest.fn(),
  save: jest.fn(),
};
export const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
export { tripFixture };

export let setup: CompareTripsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  budgetSpies.findByTripIds.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      CompareTripsUseCase,
      { provide: 'ITripRepository', useValue: spies },
      { provide: 'ITripBudgetRepository', useValue: budgetSpies },
    ],
  }).compile();

  setup = module.get(CompareTripsUseCase);
});
