import { buildGoal } from '@finance/domain/entity/mocks/GoalEntity.fixture';

import { repositories, setup, TODAY } from './index.mocks';

it('SHOULD recalculate each goal once AND ignore unknown ids (AC 3)', async () => {
  repositories.goals.findGoalsByIds.mockResolvedValue([buildGoal(), buildGoal({ id: 'goal-2' })]);

  await setup.execute({
    goalIds: ['goal-1', 'goal-1', 'goal-2', 'gone'],
    locale: 'en-US',
    today: TODAY,
  });

  expect(repositories.goals.findGoalsByIds).toHaveBeenCalledWith(['goal-1', 'goal-2', 'gone']);
  expect(repositories.state.sync).toHaveBeenCalledTimes(2);
  expect(repositories.state.sync).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'goal-2' }),
    TODAY,
    'en-US',
  );
});

it('SHOULD do nothing for no ids', async () => {
  repositories.goals.findGoalsByIds.mockResolvedValue([]);

  await setup.execute({ goalIds: [], today: TODAY });

  expect(repositories.state.sync).not.toHaveBeenCalled();
});
