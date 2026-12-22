import {
  buildGoal,
  buildGoalMonth,
  buildGoalSource,
} from '@finance/domain/entity/mocks/GoalEntity.fixture';

import { repositories, setup } from './index.mocks';

const today = '2027-01-01';

function figuresWith(inflow: number, balanceStart = 124000) {
  return {
    accounts: new Map([
      [
        'account-savings',
        {
          archived: false,
          balances: { '2026-11-30': 90000, '2026-12-31': balanceStart },
          currency: 'BRL',
          id: 'account-savings',
          inflow,
          name: 'Savings',
          type: 'SAVINGS',
        },
      ],
    ]),
    assets: new Map(),
    transferIns: [],
  };
}

it('SHOULD freeze what came in during the past month AND delete the open items of past months (AC 12)', async () => {
  repositories.goals.findUnfrozenGoalMonths.mockResolvedValue([
    buildGoalMonth({ month: '2026-12' }),
  ]);
  repositories.figures.load.mockResolvedValue(figuresWith(34000));

  await expect(setup.execute({ goalIds: ['goal-1'], today })).resolves.toBe(1);

  expect(repositories.goals.findUnfrozenGoalMonths).toHaveBeenCalledWith('2027-01', ['goal-1']);
  expect(repositories.figures.load).toHaveBeenCalledWith(
    { accountIds: ['account-savings'], assetIds: [], sinceStartAccountIds: [] },
    { dates: ['2026-11-30'], from: '2026-12-01', to: '2026-12-31', today },
  );
  expect(repositories.goals.freezeGoalMonth).toHaveBeenCalledWith({
    cameIn: 34000,
    goalId: 'goal-1',
    month: '2026-12',
  });
  expect(repositories.inbox.deleteOpenGoalItemsBefore).toHaveBeenCalledWith('2027-01-01', [
    'goal-1',
  ]);
});

it('SHOULD limit what came in to the room under the cap at the start of the month', async () => {
  repositories.goals.findUnfrozenGoalMonths.mockResolvedValue([
    buildGoalMonth({ month: '2026-12' }),
  ]);
  repositories.goals.findGoalsByIds.mockResolvedValue([
    buildGoal({ sources: [buildGoalSource({ cap: 100000 })] }),
  ]);
  // The day before the month the account held R$ 900,00 and the cap is R$ 1.000,00: R$ 100,00 free.
  repositories.figures.load.mockResolvedValue({
    ...figuresWith(34000),
    accounts: new Map([
      [
        'account-savings',
        {
          archived: false,
          balances: { '2026-11-30': 90000 },
          currency: 'BRL',
          id: 'account-savings',
          inflow: 340000,
          name: 'Savings',
          type: 'SAVINGS',
        },
      ],
    ]),
  });

  await setup.execute({ today });

  expect(repositories.goals.freezeGoalMonth).toHaveBeenCalledWith(
    expect.objectContaining({ cameIn: 10000 }),
  );
});

it('SHOULD freeze each month once WHEN several are open AND skip goals that are gone', async () => {
  repositories.goals.findUnfrozenGoalMonths.mockResolvedValue([
    buildGoalMonth({ month: '2026-11' }),
    buildGoalMonth({ month: '2026-12' }),
    buildGoalMonth({ goalId: 'gone', month: '2026-12' }),
  ]);
  repositories.figures.load.mockResolvedValue(figuresWith(0));

  await expect(setup.execute({ today })).resolves.toBe(2);

  expect(repositories.figures.load).toHaveBeenCalledTimes(2);
  expect(repositories.goals.freezeGoalMonth).toHaveBeenCalledTimes(2);
});

it('SHOULD read nothing WHEN no month is open, but still delete the open items of past months', async () => {
  await expect(setup.execute({ today })).resolves.toBe(0);

  expect(repositories.goals.findGoalsByIds).not.toHaveBeenCalled();
  expect(repositories.figures.load).not.toHaveBeenCalled();
  expect(repositories.inbox.deleteOpenGoalItemsBefore).toHaveBeenCalledWith(
    '2027-01-01',
    undefined,
  );
});
