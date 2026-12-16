import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { savingsGoalRepositorySpies } from '@travel/domain/entity/mocks/savingsGoal.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';
import { TripStatus } from '@travel/domain/enum';

import { DeleteTripSavingsGoalUseCase } from './index';

const trips = tripRepositorySpies();
const goals = savingsGoalRepositorySpies();
const base = { accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }], id: 'trip-1' };
const useCase = new DeleteTripSavingsGoalUseCase(trips as never, goals as never);

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
});

describe('DeleteTripSavingsGoalUseCase', () => {
  it('SHOULD delete the goal, also on a DONE trip', async () => {
    goals.delete.mockResolvedValue(true);
    trips.findById.mockResolvedValue(tripFixture({ status: TripStatus.DONE }));

    await useCase.execute(base);

    expect(goals.delete).toHaveBeenCalledWith('trip-1');
  });

  it('SHOULD answer 404 WHEN there is no goal', async () => {
    goals.delete.mockResolvedValue(false);

    await expect(useCase.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('SHOULD refuse on a CANCELLED trip', async () => {
    trips.findById.mockResolvedValue(tripFixture({ status: TripStatus.CANCELLED }));

    await expect(useCase.execute(base)).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(goals.delete).not.toHaveBeenCalled();
  });
});
