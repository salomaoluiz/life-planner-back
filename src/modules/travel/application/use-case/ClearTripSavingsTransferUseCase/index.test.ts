import { NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { savingsGoalRepositorySpies } from '@travel/domain/entity/mocks/savingsGoal.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { ClearTripSavingsTransferUseCase } from './index';

const trips = tripRepositorySpies();
const goals = savingsGoalRepositorySpies();
const base = { accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }], id: 'trip-1' };
const useCase = new ClearTripSavingsTransferUseCase(trips as never, goals as never);

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
});

describe('ClearTripSavingsTransferUseCase', () => {
  it('SHOULD only unlink the transfer', async () => {
    goals.clearTransfer.mockResolvedValue(true);

    await useCase.execute(base);

    expect(goals.clearTransfer).toHaveBeenCalledWith('trip-1');
  });

  it('SHOULD answer 404 WHEN there is no goal', async () => {
    goals.clearTransfer.mockResolvedValue(false);

    await expect(useCase.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });
});
