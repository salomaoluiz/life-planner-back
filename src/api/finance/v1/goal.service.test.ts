import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup, viewMock } from './goal.service.mocks';

const body = {
  deadlineMonth: '2027-06',
  name: 'Printer',
  owner: OwnerType.USER,
  ownerId: mocks.userId,
  sources: [{ accountId: 'account-savings', kind: 'ACCOUNT' as const }],
  target: 300000,
};

it('SHOULD list the summaries with the totals and the trip goals (AC 13)', async () => {
  const result = await setup.findAll(mocks.userId, { ownerIds: ['user-1'], status: 'ACTIVE' });

  expect(mocks.useCases.getAll.execute).toHaveBeenCalledWith({
    accessibleOwners: mocks.accessibleOwners,
    ownerIds: ['user-1'],
    status: 'ACTIVE',
    today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
  });
  expect(result.items[0]).toMatchObject({
    id: 'goal-1',
    left: 176000,
    percentBp: 4133,
    state: 'AHEAD',
  });
  expect(result.tripGoals).toEqual([]);
});

it('SHOULD read one goal with its months and plan', async () => {
  const result = await setup.findById(mocks.userId, 'goal-1');

  expect(result.goal).toMatchObject({ notes: 'for work', overlaps: [] });
  expect(result.months).toHaveLength(1);
  expect(result.plan).toHaveLength(1);
});

it('SHOULD create with the favorite account AND answer with the detail read back', async () => {
  const result = await setup.create(mocks.userId, body);

  expect(mocks.useCases.create.execute).toHaveBeenCalledWith(
    expect.objectContaining({
      accessibleOwners: mocks.accessibleOwners,
      favoriteAccountId: 'account-origin',
      userId: mocks.userId,
    }),
  );
  expect(mocks.useCases.favorite.execute).toHaveBeenCalledWith({ userId: mocks.userId });
  expect(mocks.useCases.get.execute).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'goal-1' }),
  );
  expect(result.id).toBe('goal-1');
});

it('SHOULD update, preview and delete with the accessible owners', async () => {
  await setup.update(mocks.userId, 'goal-1', { archived: true });
  await setup.preview(mocks.userId, { ...body, goalId: 'goal-1' });
  await setup.delete(mocks.userId, 'goal-1');

  expect(mocks.useCases.update.execute).toHaveBeenCalledWith(
    expect.objectContaining({ archived: true, id: 'goal-1' }),
  );
  expect(mocks.useCases.preview.execute).toHaveBeenCalledWith(
    expect.objectContaining({ accessibleOwners: mocks.accessibleOwners, goalId: 'goal-1' }),
  );
  expect(mocks.useCases.delete.execute).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'goal-1' }),
  );
});

it('SHOULD give a goal that no longer asks for money no current block', async () => {
  mocks.useCases.getAll.execute.mockResolvedValue({
    totals: {},
    tripGoals: [],
    views: [viewMock({ state: 'DONE' })],
  });

  const result = await setup.findAll(mocks.userId, {});

  expect(result.items[0].current).toBeNull();
});
