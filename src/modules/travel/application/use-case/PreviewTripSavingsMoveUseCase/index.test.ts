import { NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { savingsGoalRepositorySpies } from '@travel/domain/entity/mocks/savingsGoal.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { PreviewTripSavingsMoveUseCase } from './index';

const trips = tripRepositorySpies();
const goals = savingsGoalRepositorySpies();
const base = {
  accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
  familyId: 'fam-1',
  id: 'trip-1',
};
const useCase = new PreviewTripSavingsMoveUseCase(trips as never, goals as never);

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
});

describe('PreviewTripSavingsMoveUseCase', () => {
  it('SHOULD report what the move removes', async () => {
    goals.previewMove.mockResolvedValue({ sourcesRemoved: 2, transferUnlinked: true });

    await expect(useCase.execute(base)).resolves.toEqual({
      sourcesRemoved: 2,
      transferUnlinked: true,
    });
    expect(goals.previewMove).toHaveBeenCalledWith('trip-1', 'fam-1');
  });

  it('SHOULD answer 404 for a trip the caller cannot read', async () => {
    trips.findById.mockResolvedValue(null);

    await expect(useCase.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });
});
