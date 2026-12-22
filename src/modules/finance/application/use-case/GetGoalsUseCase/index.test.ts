import { buildGoal } from '@finance/domain/entity/mocks/GoalEntity.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { owners, repositories, setup, TODAY, viewOf } from './index.mocks';

const input = { accessibleOwners: owners, today: TODAY };
const open = { id: 'item-1', status: 'OPEN' } as never;

function views() {
  return [
    viewOf({ cameIn: 10000, item: open, left: 20000, needed: 30000, saved: 90000 }),
    viewOf({
      goal: buildGoal({ id: 'goal-2', target: 200000 }),
      saved: 200000,
      state: 'DONE',
    }),
    viewOf({
      cameIn: 0,
      goal: buildGoal({ id: 'goal-3', target: 100000 }),
      left: 5000,
      needed: 5000,
      saved: 0,
      state: 'AHEAD',
    }),
  ];
}

it('SHOULD run the gate for the owners, then read goals, items and trip goals ONCE (AC 13)', async () => {
  repositories.state.load.mockResolvedValue(views());
  repositories.external.tripGoals.mockResolvedValue({
    cards: [{ tripId: 'trip-1' }],
    sources: [],
  });

  const result = await setup.execute(input);

  expect(repositories.gate.run).toHaveBeenCalledWith(owners, TODAY);
  expect(repositories.goals.findGoalsByOwners).toHaveBeenCalledWith(owners, 'ACTIVE');
  expect(repositories.external.tripGoals).toHaveBeenCalledWith({
    cards: true,
    owners,
    today: TODAY,
  });
  expect(result.tripGoals).toEqual([{ tripId: 'trip-1' }]);
  expect(result.views).toHaveLength(3);
});

it('SHOULD total the active goals but only count the month of the goals that still ask for money', async () => {
  repositories.state.load.mockResolvedValue(views());

  const { totals } = await setup.execute(input);

  expect(totals).toEqual({
    cameInThisMonth: 10000,
    leftThisMonth: 25000,
    neededThisMonth: 35000,
    openItems: 1,
    saved: 290000,
    target: 600000,
  });
});

it('SHOULD list the archived goals without totals, trip goals or the gate of trips', async () => {
  repositories.state.load.mockResolvedValue(views());

  const result = await setup.execute({ ...input, status: 'ARCHIVED' });

  expect(repositories.goals.findGoalsByOwners).toHaveBeenCalledWith(owners, 'ARCHIVED');
  expect(repositories.external.tripGoals).not.toHaveBeenCalled();
  expect(result.tripGoals).toEqual([]);
  expect(result.totals.saved).toBe(0);
});

it('SHOULD narrow to the requested owners AND skip archived families in the all view', async () => {
  const all = [
    ...owners,
    { archived: true, owner: OwnerType.FAMILY, ownerId: 'archived-1' },
    { owner: OwnerType.FAMILY, ownerId: 'family-1' },
  ];

  await setup.execute({ ...input, accessibleOwners: all });
  expect(repositories.goals.findGoalsByOwners).toHaveBeenLastCalledWith([all[0], all[2]], 'ACTIVE');

  await setup.execute({ ...input, accessibleOwners: all, ownerIds: ['family-1'] });
  expect(repositories.goals.findGoalsByOwners).toHaveBeenLastCalledWith([all[2]], 'ACTIVE');
});

it('SHOULD answer empty without reading anything WHEN no owner is readable', async () => {
  const result = await setup.execute({ ...input, ownerIds: ['nobody'] });

  expect(result).toEqual({ totals: expect.any(Object), tripGoals: [], views: [] });
  expect(repositories.gate.run).not.toHaveBeenCalled();
});
