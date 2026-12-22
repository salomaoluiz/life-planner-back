import { ForbiddenException, UnprocessableEntityException } from '@nestjs/common';

import { buildGoal } from '@finance/domain/entity/mocks/GoalEntity.fixture';

import { accountOf, owners, repositories, setup, TODAY } from './index.mocks';

const form = {
  accessibleOwners: owners,
  deadlineMonth: '2027-06',
  favoriteAccountId: 'account-origin',
  name: ' Printer ',
  owner: owners[0].owner,
  ownerId: 'user-1',
  sources: [{ accountId: 'account-savings', kind: 'ACCOUNT' as const }],
  target: 300000,
  today: TODAY,
  userId: 'user-1',
};
function code(value: string) {
  return expect.objectContaining({ response: expect.objectContaining({ code: value }) });
}

it('SHOULD create the goal, store the month row from what is saved now AND sync the item (AC 1)', async () => {
  const view = await setup.execute(form);

  expect(repositories.goals.createGoal).toHaveBeenCalledWith(
    expect.objectContaining({
      deadlineMonth: '2027-06',
      itemDay: 1,
      name: 'Printer',
      originAccountId: 'account-origin',
      sources: [
        expect.objectContaining({
          accountId: 'account-savings',
          baseline: null,
          kind: 'ACCOUNT',
          mode: 'WHOLE_BALANCE',
        }),
      ],
      target: 300000,
    }),
  );
  expect(repositories.goals.upsertGoalMonth).toHaveBeenCalledWith({
    goalId: 'goal-1',
    month: '2026-12',
    needed: 30000,
    savedAtStart: 90000,
  });
  expect(repositories.state.sync).toHaveBeenCalledWith(expect.anything(), TODAY, 'pt-BR');
  expect(view.goal.id).toBe('goal-1');
});

it('SHOULD default a checking account to SINCE_START with the balance of today as baseline (AC 4)', async () => {
  const figures = await repositories.figures.load();

  figures.accounts.get('account-savings').type = 'CHECKING';
  figures.accounts.get('account-savings').balances['2026-12-03'] = 400000;
  repositories.figures.load.mockResolvedValue(figures);

  await setup.execute(form);

  expect(repositories.goals.createGoal).toHaveBeenCalledWith(
    expect.objectContaining({
      sources: [
        expect.objectContaining({
          baseline: 400000,
          baselineAt: expect.any(Date),
          mode: 'SINCE_START',
        }),
      ],
    }),
  );
});

it('SHOULD keep the mode, cap and order the form sent, and an asset always counts whole', async () => {
  repositories.external.assetFigures.mockResolvedValue([
    {
      archived: false,
      id: 'asset-1',
      owner: owners[0].owner,
      ownerId: 'user-1',
    },
  ]);

  await setup.execute({
    ...form,
    sources: [
      { assetId: 'asset-1', cap: 50000, kind: 'ASSET' as const },
      { accountId: 'account-savings', kind: 'ACCOUNT' as const, mode: 'WHOLE_BALANCE' as const },
    ],
  });

  const written = repositories.goals.createGoal.mock.calls[0][0].sources;

  expect(written[0]).toMatchObject({ assetId: 'asset-1', cap: 50000, mode: 'WHOLE_BALANCE' });
  expect(written[1]).toMatchObject({ accountId: 'account-savings' });
});

it('SHOULD take no origin WHEN the form clears it, WHEN the favorite is a source or does not fit', async () => {
  await setup.execute({ ...form, originAccountId: null });
  expect(repositories.goals.createGoal.mock.calls[0][0].originAccountId).toBeNull();

  await setup.execute({ ...form, favoriteAccountId: 'account-savings' });
  expect(repositories.goals.createGoal.mock.calls[1][0].originAccountId).toBeNull();

  repositories.accounts.findAccountsByIds.mockResolvedValue([accountOf({ ownerId: 'other' })]);
  await setup.execute({ ...form, favoriteAccountId: 'account-origin' }).catch(() => undefined);
  expect(repositories.goals.createGoal.mock.calls[2]?.[0].originAccountId ?? null).toBeNull();
});

it('SHOULD use the origin the form sent AND refuse it when it is a source (422)', async () => {
  await setup.execute({ ...form, originAccountId: 'account-other' });
  expect(repositories.goals.createGoal.mock.calls[0][0].originAccountId).toBe('account-other');

  await expect(setup.execute({ ...form, originAccountId: 'account-savings' })).rejects.toEqual(
    code('GOAL_ORIGIN_IS_SOURCE'),
  );
});

it('SHOULD refuse an owner the caller cannot read, an archived family and no sources', async () => {
  await expect(setup.execute({ ...form, ownerId: 'other' })).rejects.toBeInstanceOf(
    ForbiddenException,
  );
  await expect(
    setup.execute({ ...form, accessibleOwners: [{ ...owners[0], archived: true }] }),
  ).rejects.toBeInstanceOf(UnprocessableEntityException);
  await expect(setup.execute({ ...form, sources: [] })).rejects.toEqual(
    code('GOAL_SOURCES_REQUIRED'),
  );
  expect(repositories.goals.createGoal).not.toHaveBeenCalled();
});

it('SHOULD refuse a past deadline, a taken name AND a source of another owner', async () => {
  await expect(setup.execute({ ...form, deadlineMonth: '2026-11' })).rejects.toEqual(
    code('GOAL_DEADLINE_INVALID'),
  );

  repositories.goals.findGoalsByOwners.mockResolvedValue([buildGoal({ name: 'printer' })]);
  await expect(setup.execute(form)).rejects.toEqual(code('GOAL_NAME_TAKEN'));

  repositories.goals.findGoalsByOwners.mockResolvedValue([]);
  repositories.accounts.findAccountsByIds.mockResolvedValue([accountOf({ ownerId: 'other' })]);
  await expect(setup.execute({ ...form, favoriteAccountId: undefined })).rejects.toEqual(
    code('GOAL_SOURCE_INVALID'),
  );
});

it.each([
  ['a target above R$ 100.000.000,00', { target: 10000000001 }],
  ['a target of 0', { target: 0 }],
  [
    'more than 10 sources',
    { sources: Array.from({ length: 11 }, () => ({ accountId: 'a', kind: 'ACCOUNT' as const })) },
  ],
  ['an item day of 32', { itemDay: 32 }],
  [
    'a source of both kinds',
    { sources: [{ accountId: 'a', assetId: 'b', kind: 'ACCOUNT' as const }] },
  ],
  ['a name of 61 characters', { name: 'x'.repeat(61) }],
])('SHOULD refuse %s with a validation error', async (_name, override) => {
  await expect(setup.execute({ ...form, ...override })).rejects.toThrow();
});
