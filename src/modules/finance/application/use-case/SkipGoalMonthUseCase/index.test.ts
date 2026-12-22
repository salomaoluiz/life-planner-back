import { buildGoal } from '@finance/domain/entity/mocks/GoalEntity.fixture';

import { repositories, setup, TODAY } from './index.mocks';

const input = { goalId: 'goal-1', month: '2026-12-01', today: TODAY };

it('SHOULD mark the month skipped without recalculating (AC 7)', async () => {
  await setup.execute({ ...input, skipped: true });

  expect(repositories.goals.setGoalMonthSkipped).toHaveBeenCalledWith('goal-1', '2026-12', true);
  expect(repositories.state.sync).not.toHaveBeenCalled();
});

it('SHOULD unmark the month AND recalculate the goal on undo', async () => {
  repositories.goals.findGoalById.mockResolvedValue(buildGoal());

  await setup.execute({ ...input, locale: 'en-US', skipped: false });

  expect(repositories.goals.setGoalMonthSkipped).toHaveBeenCalledWith('goal-1', '2026-12', false);
  expect(repositories.state.sync).toHaveBeenCalledWith(expect.anything(), TODAY, 'en-US');
});

it('SHOULD only unmark WHEN the goal is gone', async () => {
  repositories.goals.findGoalById.mockResolvedValue(undefined);

  await setup.execute({ ...input, skipped: false });

  expect(repositories.state.sync).not.toHaveBeenCalled();
});
