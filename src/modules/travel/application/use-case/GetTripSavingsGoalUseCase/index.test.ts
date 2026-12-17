import { NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  savingsGoalFixture,
  savingsGoalRepositorySpies,
} from '@travel/domain/entity/mocks/savingsGoal.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';
import { TripStatus } from '@travel/domain/enum';

import { GetTripSavingsGoalUseCase } from './index';

const trips = tripRepositorySpies();
const goals = savingsGoalRepositorySpies();
const base = { accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }], id: 'trip-1' };
const useCase = new GetTripSavingsGoalUseCase(trips as never, goals as never);

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
});

describe('GetTripSavingsGoalUseCase', () => {
  it('SHOULD return the goal, writable on a planning trip', async () => {
    goals.findByTripId.mockResolvedValue(savingsGoalFixture());

    await expect(useCase.execute(base)).resolves.toMatchObject({
      goal: { id: 'goal-1' },
      readOnly: false,
    });
  });

  it('SHOULD return null without a goal AND read only on a DONE or CANCELLED trip', async () => {
    goals.findByTripId.mockResolvedValue(null);
    trips.findById.mockResolvedValue(tripFixture({ status: TripStatus.DONE }));

    await expect(useCase.execute(base)).resolves.toMatchObject({ goal: null, readOnly: true });

    trips.findById.mockResolvedValue(tripFixture({ status: TripStatus.CANCELLED }));

    await expect(useCase.execute(base)).resolves.toMatchObject({ readOnly: true });
  });

  it('SHOULD be read only for an archived family', async () => {
    trips.findById.mockResolvedValue(tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }));
    goals.findByTripId.mockResolvedValue(null);

    await expect(
      useCase.execute({
        ...base,
        accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
      }),
    ).resolves.toMatchObject({ readOnly: true });
  });

  it('SHOULD answer 404 WHEN the trip is not readable', async () => {
    trips.findById.mockResolvedValue(null);

    await expect(useCase.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });
  it('SHOULD refuse an idea with 422 TRIP_IS_IDEA (spec 164 FR 22)', async () => {
    trips.findById.mockResolvedValue(
      tripFixture({ endDate: undefined, startDate: undefined, status: 'IDEA' as never }),
    );

    await expect(useCase.execute(base)).rejects.toMatchObject({
      response: { code: 'TRIP_IS_IDEA' },
      status: 422,
    });
  });
});
