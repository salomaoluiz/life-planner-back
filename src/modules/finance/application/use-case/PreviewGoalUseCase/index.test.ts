import { ForbiddenException, NotFoundException } from '@nestjs/common';

import { buildGoal, buildGoalSource } from '@finance/domain/entity/mocks/GoalEntity.fixture';

import { owners, repositories, setup, TODAY } from './index.mocks';

const form = {
  accessibleOwners: owners,
  deadlineMonth: '2027-06',
  owner: owners[0].owner,
  ownerId: 'user-1',
  sources: [{ accountId: 'account-savings', kind: 'ACCOUNT' as const }],
  target: 300000,
  today: TODAY,
};

it('SHOULD answer the plan of a new goal from what is saved now (AC 1)', async () => {
  const result = await setup.execute(form);

  expect(result).toMatchObject({
    counted: [
      { counted: 90000, id: 'account-savings', kind: 'ACCOUNT', name: 'Savings', value: 90000 },
    ],
    left: 210000,
    monthsLeft: 7,
    neededThisMonth: 30000,
    saved: 90000,
  });
  expect(result.plan).toHaveLength(7);
  expect(result.plan[0]).toEqual({ amount: 30000, month: '2026-12', savedAfter: 120000 });
  expect(result.plan[6].savedAfter).toBe(300000);
});

it('SHOULD show a new SINCE_START checking source counting 0 (its baseline is the balance now)', async () => {
  const figures = await repositories.figures.load();

  figures.accounts.get('account-savings').type = 'CHECKING';
  repositories.figures.load.mockResolvedValue(figures);

  const result = await setup.execute(form);

  expect(result).toMatchObject({ left: 300000, neededThisMonth: 42900, saved: 0 });
  expect(result.counted[0]).toMatchObject({ counted: 0, value: 90000 });
});

it('SHOULD use the end of the previous month for an edit AND keep the baseline of a source that stays', async () => {
  repositories.goals.findGoalById.mockResolvedValue(buildGoal());

  const edit = await setup.execute({ ...form, goalId: 'goal-1' });

  // (3.000 - 600) / 7 = 342,86 -> R$ 343,00
  expect(edit.neededThisMonth).toBe(34300);

  repositories.goals.findGoalById.mockResolvedValue(
    buildGoal({ sources: [buildGoalSource({ baseline: 70000, mode: 'SINCE_START' })] }),
  );

  const kept = await setup.execute({
    ...form,
    goalId: 'goal-1',
    sources: [{ accountId: 'account-savings', kind: 'ACCOUNT' as const }],
  });

  expect(kept.counted[0].counted).toBe(20000);
});

it('SHOULD cap a source AND report the overlaps with the other goals of the owner but not with itself', async () => {
  repositories.goals.findGoalsByOwners.mockResolvedValue([
    buildGoal({ id: 'goal-1' }),
    buildGoal({ id: 'goal-2', name: 'Trip fund' }),
  ]);

  const capped = await setup.execute({
    ...form,
    sources: [{ accountId: 'account-savings', cap: 50000, kind: 'ACCOUNT' as const }],
  });

  expect(capped.saved).toBe(50000);
  expect(capped.overlaps).toEqual([]);

  const open = await setup.execute({ ...form, goalId: 'goal-1' });

  expect(open.overlaps).toEqual([
    { goalId: 'goal-2', name: 'Trip fund', sourceId: 'account-savings', sourceKind: 'ACCOUNT' },
  ]);
});

it('SHOULD preview a form without sources AND refuse a foreign owner or a goal it cannot read', async () => {
  await expect(setup.execute({ ...form, sources: [] })).resolves.toMatchObject({
    counted: [],
    saved: 0,
  });
  await expect(setup.execute({ ...form, ownerId: 'other' })).rejects.toBeInstanceOf(
    ForbiddenException,
  );

  repositories.goals.findGoalById.mockResolvedValue(undefined);
  await expect(setup.execute({ ...form, goalId: 'goal-9' })).rejects.toBeInstanceOf(
    NotFoundException,
  );
});
