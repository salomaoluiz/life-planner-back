import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { buildGoal, buildGoalSource } from '@finance/domain/entity/mocks/GoalEntity.fixture';

import { owners, repositories, setup, TODAY } from './index.mocks';

const base = { accessibleOwners: owners, id: 'goal-1', today: TODAY, userId: 'user-1' };
function code(value: string) {
  return expect.objectContaining({ response: expect.objectContaining({ code: value }) });
}

it('SHOULD change a name without touching the amount of the month', async () => {
  await setup.execute({ ...base, name: 'New printer' });

  expect(repositories.goals.updateGoal).toHaveBeenCalledWith(
    'goal-1',
    expect.objectContaining({ name: 'New printer', sources: undefined, target: undefined }),
  );
  expect(repositories.goals.upsertGoalMonth).not.toHaveBeenCalled();
  expect(repositories.state.sync).toHaveBeenCalledWith(expect.anything(), TODAY, 'pt-BR');
});

it('SHOULD recalculate the month from the end of the previous month WHEN the target changes (FR 3)', async () => {
  await setup.execute({ ...base, target: 400000 });

  expect(repositories.state.load).toHaveBeenCalledWith(
    [expect.objectContaining({ id: 'goal-1' })],
    TODAY,
    new Set(['goal-1']),
  );
  expect(repositories.goals.upsertGoalMonth).toHaveBeenCalledWith({
    goalId: 'goal-1',
    month: '2026-12',
    needed: 30000,
    savedAtStart: 90000,
  });
});

it('SHOULD recalculate WHEN the deadline or the sources change, and validate the new deadline', async () => {
  await setup.execute({ ...base, deadlineMonth: '2027-09' });
  expect(repositories.goals.upsertGoalMonth).toHaveBeenCalledTimes(1);

  await expect(setup.execute({ ...base, deadlineMonth: '2026-11' })).rejects.toEqual(
    code('GOAL_DEADLINE_INVALID'),
  );

  await setup.execute({
    ...base,
    sources: [{ accountId: 'account-savings', kind: 'ACCOUNT' as const }],
  });
  expect(repositories.goals.upsertGoalMonth).toHaveBeenCalledTimes(2);
});

it('SHOULD not ask a deadline that is already in the past again WHEN only another field changes', async () => {
  repositories.goals.findGoalById.mockResolvedValue(buildGoal({ deadlineMonth: '2026-10' }));

  await expect(
    setup.execute({ ...base, deadlineMonth: '2026-10', name: 'Printer 2' }),
  ).resolves.toBeDefined();
});

it('SHOULD keep the id and baseline of a source that stays AND store a new baseline WHEN it becomes SINCE_START', async () => {
  repositories.goals.findGoalById.mockResolvedValue(
    buildGoal({
      sources: [
        buildGoalSource({ baseline: 5000, id: 'source-1', mode: 'SINCE_START' }),
        buildGoalSource({ accountId: 'account-2', id: 'source-2', position: 1 }),
      ],
    }),
  );
  repositories.figures.load.mockResolvedValue({
    accounts: new Map([
      ['account-2', { balances: { [TODAY]: 77000 }, id: 'account-2', type: 'SAVINGS' }],
    ]),
    assets: new Map(),
    transferIns: [],
  });

  await setup.execute({
    ...base,
    sources: [
      { accountId: 'account-savings', kind: 'ACCOUNT' as const, mode: 'WHOLE_BALANCE' as const },
      { accountId: 'account-2', kind: 'ACCOUNT' as const, mode: 'SINCE_START' as const },
    ],
  });

  const written = repositories.goals.updateGoal.mock.calls[0][1].sources;

  expect(written[0]).toMatchObject({ baseline: null, id: 'source-1', mode: 'WHOLE_BALANCE' });
  expect(written[1]).toMatchObject({ baseline: 77000, id: 'source-2', mode: 'SINCE_START' });
});

it('SHOULD keep the baseline WHEN a SINCE_START source stays SINCE_START', async () => {
  repositories.goals.findGoalById.mockResolvedValue(
    buildGoal({
      sources: [
        buildGoalSource({
          baseline: 5000,
          baselineAt: new Date('2026-12-01T10:00:00.000Z'),
          id: 'source-1',
          mode: 'SINCE_START',
        }),
      ],
    }),
  );

  await setup.execute({
    ...base,
    sources: [{ accountId: 'account-savings', cap: 70000, kind: 'ACCOUNT' as const }],
  });

  expect(repositories.goals.updateGoal.mock.calls[0][1].sources[0]).toMatchObject({
    baseline: 5000,
    baselineAt: new Date('2026-12-01T10:00:00.000Z'),
    cap: 70000,
    id: 'source-1',
    mode: 'SINCE_START',
  });
});

it('SHOULD archive and reactivate AND refuse to reactivate a goal whose name was taken', async () => {
  await setup.execute({ ...base, archived: true });
  expect(repositories.goals.updateGoal.mock.calls[0][1].archivedAt).toBeInstanceOf(Date);

  repositories.goals.findGoalById.mockResolvedValue(buildGoal({ archivedAt: new Date() }));
  repositories.goals.updateGoal.mockResolvedValue(buildGoal());
  await setup.execute({ ...base, archived: false });
  expect(repositories.goals.updateGoal.mock.calls[1][1].archivedAt).toBeNull();

  repositories.goals.findGoalsByOwners.mockResolvedValue([buildGoal({ id: 'goal-9' })]);
  await expect(setup.execute({ ...base, archived: false })).rejects.toEqual(
    code('GOAL_NAME_TAKEN'),
  );
});

it('SHOULD not recalculate an archived goal AND refuse an empty source list', async () => {
  repositories.goals.updateGoal.mockResolvedValue(buildGoal({ archivedAt: new Date() }));
  await setup.execute({ ...base, archived: true, target: 400000 });
  expect(repositories.goals.upsertGoalMonth).not.toHaveBeenCalled();

  await expect(setup.execute({ ...base, sources: [] })).rejects.toEqual(
    code('GOAL_SOURCES_REQUIRED'),
  );
});

it('SHOULD validate the origin account WHEN it changes (not a source, same owner)', async () => {
  await expect(setup.execute({ ...base, originAccountId: 'account-savings' })).rejects.toEqual(
    code('GOAL_ORIGIN_IS_SOURCE'),
  );
  await expect(setup.execute({ ...base, originAccountId: 'account-new' })).resolves.toBeDefined();
  await expect(setup.execute({ ...base, originAccountId: null })).resolves.toBeDefined();
  const calls = repositories.goals.updateGoal.mock.calls;

  expect(calls[calls.length - 1][1].originAccountId).toBeNull();
});

it('SHOULD answer 404 for a goal of another owner AND 422 for an archived family', async () => {
  repositories.goals.findGoalById.mockResolvedValue(buildGoal({ ownerId: 'other' }));
  await expect(setup.execute({ ...base, name: 'x' })).rejects.toBeInstanceOf(NotFoundException);

  repositories.goals.findGoalById.mockResolvedValue(buildGoal());
  await expect(
    setup.execute({ ...base, accessibleOwners: [{ ...owners[0], archived: true }], name: 'x' }),
  ).rejects.toBeInstanceOf(UnprocessableEntityException);
});
