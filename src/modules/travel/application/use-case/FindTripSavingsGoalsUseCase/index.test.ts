import {
  savingsGoalFixture,
  savingsGoalRepositorySpies,
} from '@travel/domain/entity/mocks/savingsGoal.fixture';

import { FindTripSavingsGoalsUseCase } from './index';

const goals = savingsGoalRepositorySpies();

it('SHOULD return the goals of the trips keyed by trip id in ONE read', async () => {
  goals.findByTripIds.mockResolvedValue([savingsGoalFixture({ tripId: 'trip-7' })]);

  const result = await new FindTripSavingsGoalsUseCase(goals as never).execute({
    tripIds: ['trip-7', 'trip-8'],
  });

  expect(goals.findByTripIds).toHaveBeenCalledTimes(1);
  expect([...result.keys()]).toEqual(['trip-7']);
});
