import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { buildGoal } from '@finance/domain/entity/mocks/GoalEntity.fixture';

import { owners, repositories, setup, TODAY } from './index.mocks';

const input = { accessibleOwners: owners, id: 'goal-1', today: TODAY };

it('SHOULD delete the goal and nothing else (G3 a)', async () => {
  await setup.execute(input);

  expect(repositories.goals.deleteGoal).toHaveBeenCalledWith('goal-1');
  expect(repositories.accounts.findAccountsByIds).not.toHaveBeenCalled();
});

it('SHOULD answer 404 WHEN the goal is not readable AND 422 on an archived family (AC 15)', async () => {
  repositories.goals.findGoalById.mockResolvedValue(buildGoal({ ownerId: 'other' }));
  await expect(setup.execute(input)).rejects.toBeInstanceOf(NotFoundException);

  repositories.goals.findGoalById.mockResolvedValue(buildGoal());
  await expect(
    setup.execute({ ...input, accessibleOwners: [{ ...owners[0], archived: true }] }),
  ).rejects.toBeInstanceOf(UnprocessableEntityException);
  expect(repositories.goals.deleteGoal).not.toHaveBeenCalled();
});
