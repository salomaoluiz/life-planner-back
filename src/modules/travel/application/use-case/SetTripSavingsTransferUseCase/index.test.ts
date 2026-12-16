import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  savingsGoalFixture,
  savingsGoalRepositorySpies,
} from '@travel/domain/entity/mocks/savingsGoal.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { SetTripSavingsTransferUseCase } from './index';

const trips = tripRepositorySpies();
const goals = savingsGoalRepositorySpies();
const base = {
  accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
  id: 'trip-1',
  recurrenceId: 'rec-1',
  series: { ended: false, isTransfer: true, toAccountId: 'acc-1' },
};
const useCase = new SetTripSavingsTransferUseCase(trips as never, goals as never);

async function reason(series: (typeof base)['series'] | undefined): Promise<string> {
  const error = await useCase.execute({ ...base, series }).catch((caught: unknown) => caught);

  return ((error as UnprocessableEntityException).getResponse() as { reason: string }).reason;
}

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
  goals.findByTripId.mockResolvedValue(savingsGoalFixture());
});

describe('SetTripSavingsTransferUseCase', () => {
  it('SHOULD link a transfer series whose destination is an account source', async () => {
    await useCase.execute(base);

    expect(goals.setTransfer).toHaveBeenCalledWith('trip-1', 'rec-1');
  });

  it('SHOULD refuse with the reason (NOT_TRANSFER, ENDED, DESTINATION_NOT_SOURCE)', async () => {
    expect(await reason(undefined)).toBe('NOT_TRANSFER');
    expect(await reason({ ...base.series, isTransfer: false })).toBe('NOT_TRANSFER');
    expect(await reason({ ...base.series, ended: true })).toBe('ENDED');
    expect(await reason({ ...base.series, toAccountId: 'other' })).toBe('DESTINATION_NOT_SOURCE');
    expect(goals.setTransfer).not.toHaveBeenCalled();
  });

  it('SHOULD answer 404 WHEN the trip has no goal', async () => {
    goals.findByTripId.mockResolvedValue(null);

    await expect(useCase.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });
});
