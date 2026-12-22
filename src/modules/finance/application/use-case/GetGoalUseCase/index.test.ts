import { NotFoundException } from '@nestjs/common';

import {
  buildGoal,
  buildGoalMonth,
  buildGoalSource,
} from '@finance/domain/entity/mocks/GoalEntity.fixture';

import { owners, repositories, setup, TODAY, viewOf } from './index.mocks';

const input = { accessibleOwners: owners, id: 'goal-1', today: TODAY };

it('SHOULD run the gate for the owner, then return the view, 12 months newest last and the plan (AC 1)', async () => {
  repositories.goals.findGoalMonths.mockResolvedValue([
    buildGoalMonth({ cameIn: 5000, month: '2026-11', needed: 20000 }),
    buildGoalMonth({ month: '2026-12', skipped: true }),
  ]);
  repositories.state.load.mockResolvedValue([viewOf({ cameIn: 12000, skipped: true })]);

  const result = await setup.execute(input);

  expect(repositories.gate.run).toHaveBeenCalledWith([{ owner: 'USER', ownerId: 'user-1' }], TODAY);
  expect(repositories.goals.findGoalMonths).toHaveBeenCalledWith(['goal-1'], '2026-01');
  expect(result.months).toEqual([
    { cameIn: 5000, month: '2026-11', needed: 20000, skipped: false },
    { cameIn: 12000, month: '2026-12', needed: 30000, skipped: true },
  ]);
  expect(result.plan).toHaveLength(7);
  expect(result.plan[6]).toEqual({ amount: 30000, month: '2027-06', savedAfter: 300000 });
  expect(result.view.saved).toBe(90000);
});

it('SHOULD keep only the last 12 months', async () => {
  repositories.goals.findGoalMonths.mockResolvedValue(
    Array.from({ length: 12 }, (_value, index) =>
      buildGoalMonth({ cameIn: 1, month: `2026-${String(index + 1).padStart(2, '0')}` }),
    ).slice(0, 11),
  );

  const result = await setup.execute(input);

  expect(result.months).toHaveLength(12);
  expect(result.months[11].month).toBe('2026-12');
});

it('SHOULD warn about another goal and a trip goal on the same account (AC 6)', async () => {
  repositories.goals.findGoalsByOwners.mockResolvedValue([
    buildGoal(),
    buildGoal({ id: 'goal-2', name: 'Trip fund', sources: [buildGoalSource({ id: 'source-9' })] }),
  ]);
  repositories.external.tripGoals.mockResolvedValue({
    cards: [],
    sources: [
      {
        capped: false,
        id: 'account-savings',
        kind: 'ACCOUNT',
        tripId: 'trip-1',
        tripName: 'Viagem · Rome',
      },
    ],
  });

  const result = await setup.execute(input);

  expect(repositories.external.tripGoals).toHaveBeenCalledWith({
    cards: false,
    owners,
    today: TODAY,
  });
  expect(result.overlaps).toEqual([
    { goalId: 'goal-2', name: 'Trip fund', sourceId: 'account-savings', sourceKind: 'ACCOUNT' },
    { name: 'Viagem · Rome', sourceId: 'account-savings', sourceKind: 'ACCOUNT', tripId: 'trip-1' },
  ]);
});

it('SHOULD answer 404 WHEN the goal is not readable, without running the gate', async () => {
  repositories.goals.findGoalById.mockResolvedValue(undefined);

  await expect(setup.execute(input)).rejects.toBeInstanceOf(NotFoundException);
  expect(repositories.gate.run).not.toHaveBeenCalled();
});
