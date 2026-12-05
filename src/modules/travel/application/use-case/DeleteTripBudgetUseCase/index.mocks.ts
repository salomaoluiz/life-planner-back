import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { DeleteTripBudgetUseCase } from './index';

export const spies = tripRepositorySpies();
export const budgetSpies = { delete: jest.fn(), findByTripId: jest.fn(), save: jest.fn() };
export const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
export const base = { accessibleOwners: owners, id: 'trip-1' };
export { tripFixture };

export let setup: DeleteTripBudgetUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  spies.findById.mockResolvedValue(tripFixture());

  const module = await Test.createTestingModule({
    providers: [
      DeleteTripBudgetUseCase,
      { provide: 'ITripRepository', useValue: spies },
      { provide: 'ITripBudgetRepository', useValue: budgetSpies },
    ],
  }).compile();

  setup = module.get(DeleteTripBudgetUseCase);
});
