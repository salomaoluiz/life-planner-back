import { buildGoal } from '@finance/domain/entity/mocks/GoalEntity.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { owners, repositories, setup, TODAY, viewOf } from './index.mocks';

it('SHOULD freeze, create the rows and the missing item of every active goal for the job (no owners) (AC 12)', async () => {
  repositories.state.syncState.mockResolvedValue({ id: 'item-new' });

  const result = await setup.execute({ today: TODAY });

  expect(repositories.goals.findActiveGoals).toHaveBeenCalled();
  expect(repositories.freeze.execute).toHaveBeenCalledWith({ goalIds: undefined, today: TODAY });
  expect(repositories.state.ensureRows).toHaveBeenCalledTimes(1);
  expect(result).toEqual({ created: 1, ownerIds: ['user-1'] });
});

it('SHOULD only count an item that was missing as created, so a second run creates none', async () => {
  repositories.state.load.mockResolvedValue([viewOf({ item: { id: 'item-1' } as never })]);
  repositories.state.syncState.mockResolvedValue({ id: 'item-1' });

  await expect(setup.execute({ today: TODAY })).resolves.toMatchObject({ created: 0 });
});

it('SHOULD read the goals of the readable owners, skipping archived families', async () => {
  const family = { archived: true, owner: OwnerType.FAMILY, ownerId: 'family-1' };

  repositories.goals.findGoalsByOwners.mockResolvedValue([buildGoal()]);

  const result = await setup.execute({ owners: [...owners, family], today: TODAY });

  expect(repositories.goals.findGoalsByOwners).toHaveBeenCalledWith(owners, 'ACTIVE');
  expect(repositories.freeze.execute).toHaveBeenCalledWith({ goalIds: ['goal-1'], today: TODAY });
  expect(result.ownerIds).toEqual(['user-1']);
});

it('SHOULD read nothing else WHEN there are no goals AND report no owner as holding one', async () => {
  repositories.goals.findGoalsByOwners.mockResolvedValue([]);

  await expect(setup.execute({ owners, today: TODAY })).resolves.toEqual({
    created: 0,
    ownerIds: [],
  });
  expect(repositories.freeze.execute).not.toHaveBeenCalled();
  expect(repositories.state.load).not.toHaveBeenCalled();
});
