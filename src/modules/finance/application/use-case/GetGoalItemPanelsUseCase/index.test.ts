import { buildGoal } from '@finance/domain/entity/mocks/GoalEntity.fixture';

import { owners, repositories, setup, TODAY, viewOf } from './index.mocks';

it('SHOULD return the numbers and the sources of the record panel of readable goals only', async () => {
  const goal = buildGoal({ color: '#336699', icon: 'printer' });

  repositories.goals.findGoalsByIds.mockResolvedValue([
    goal,
    buildGoal({ id: 'goal-9', ownerId: 'other' }),
  ]);
  repositories.state.load.mockImplementation(async (goals: (typeof goal)[]) =>
    goals.map((item) =>
      viewOf({
        cameIn: 34000,
        goal: item,
        needed: 30000,
        sources: [
          {
            accountId: 'account-savings',
            assetId: null,
            kind: 'ACCOUNT',
            name: 'Savings',
          },
          { accountId: null, assetId: 'asset-1', kind: 'ASSET', name: 'Stock' },
        ] as never,
      }),
    ),
  );

  const panels = await setup.execute({
    accessibleOwners: owners,
    goalIds: ['goal-1', 'goal-9'],
    today: TODAY,
  });

  expect(panels).toEqual([
    {
      cameIn: 34000,
      color: '#336699',
      icon: 'printer',
      id: 'goal-1',
      month: '2026-12',
      name: 'Printer',
      needed: 30000,
      sources: [
        { id: 'account-savings', kind: 'ACCOUNT', name: 'Savings' },
        { id: 'asset-1', kind: 'ASSET', name: 'Stock' },
      ],
    },
  ]);
});
