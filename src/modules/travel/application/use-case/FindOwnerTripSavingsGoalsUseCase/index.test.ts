import {
  savingsGoalFixture,
  savingsGoalRepositorySpies,
} from '@travel/domain/entity/mocks/savingsGoal.fixture';

import { FindOwnerTripSavingsGoalsUseCase } from './index';

const goals = savingsGoalRepositorySpies();
const trips = { findByIds: jest.fn() };
const owners = [{ owner: 'USER' as never, ownerId: 'user-1' }];
const setup = new FindOwnerTripSavingsGoalsUseCase(goals as never, trips as never);

beforeEach(() => jest.clearAllMocks());

it('SHOULD return each goal with its trip in TWO reads (spec 168 FR 22)', async () => {
  goals.findByOwners.mockResolvedValue([
    savingsGoalFixture({ tripId: 'trip-1' }),
    savingsGoalFixture({ id: 'goal-2', tripId: 'trip-2' }),
  ]);
  trips.findByIds.mockResolvedValue([{ id: 'trip-1' }]);

  const result = await setup.execute({ accessibleOwners: owners, today: '2026-12-03' });

  expect(goals.findByOwners).toHaveBeenCalledWith(owners, '2026-12-03');
  expect(trips.findByIds).toHaveBeenCalledWith(['trip-1', 'trip-2']);
  expect(result).toEqual([
    { goal: expect.objectContaining({ tripId: 'trip-1' }), trip: { id: 'trip-1' } },
  ]);
});

it('SHOULD read no trip WHEN there is no goal AND nothing WHEN there is no owner', async () => {
  goals.findByOwners.mockResolvedValue([]);

  await expect(setup.execute({ accessibleOwners: owners, today: '2026-12-03' })).resolves.toEqual(
    [],
  );
  expect(trips.findByIds).not.toHaveBeenCalled();
  await expect(setup.execute({ accessibleOwners: [], today: '2026-12-03' })).resolves.toEqual([]);
  expect(goals.findByOwners).toHaveBeenCalledTimes(1);
});
