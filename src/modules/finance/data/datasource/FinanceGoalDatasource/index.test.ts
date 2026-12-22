import { setup, spies } from './index.mocks';

const savings = {
  account_id: 'account-1',
  kind: 'ACCOUNT' as const,
  mode: 'WHOLE_BALANCE' as const,
  position: 0,
};
const createParams = {
  deadline_month: new Date('2027-06-01T00:00:00.000Z'),
  item_day: 1,
  name: 'Printer',
  origin_account_id: 'account-2',
  owner: 'USER' as const,
  owner_id: 'user-1',
  sources: [savings],
  target: BigInt(300000),
};

it('SHOULD create the goal with its sources and origin in one nested write', async () => {
  spies.goalCreate.mockResolvedValue({ id: 'g1' });

  await expect(setup.create(createParams)).resolves.toEqual({ id: 'g1' });
  expect(spies.goalCreate).toHaveBeenCalledWith({
    data: expect.objectContaining({
      name: 'Printer',
      origin_account: { connect: { id: 'account-2' } },
      sources: {
        create: [
          {
            account: { connect: { id: 'account-1' } },
            kind: 'ACCOUNT',
            mode: 'WHOLE_BALANCE',
            position: 0,
          },
        ],
      },
    }),
    include: { sources: { orderBy: { position: 'asc' } } },
  });
});

it('SHOULD keep the sources that stay, create the new ones and delete the others on update', async () => {
  spies.goalUpdate.mockResolvedValue({ id: 'g1' });

  await setup.update('g1', {
    sources: [
      { ...savings, cap: BigInt(5000), id: 'source-1' },
      { asset_id: 'asset-1', kind: 'ASSET', mode: 'WHOLE_BALANCE', position: 1 },
    ],
  });

  const data = spies.goalUpdate.mock.calls[0][0].data;

  expect(data.sources.deleteMany).toEqual({ id: { notIn: ['source-1'] } });
  expect(data.sources.update).toEqual([
    {
      data: { cap: BigInt(5000), kind: 'ACCOUNT', mode: 'WHOLE_BALANCE', position: 0 },
      where: { id: 'source-1' },
    },
  ]);
  expect(data.sources.create).toEqual([
    { asset: { connect: { id: 'asset-1' } }, kind: 'ASSET', mode: 'WHOLE_BALANCE', position: 1 },
  ]);
});

it('SHOULD leave the sources alone WHEN they are not passed AND disconnect a cleared origin', async () => {
  spies.goalUpdate.mockResolvedValue({ id: 'g1' });

  await setup.update('g1', { name: 'New', origin_account_id: null });

  expect(spies.goalUpdate).toHaveBeenCalledWith(
    expect.objectContaining({
      data: { name: 'New', origin_account: { disconnect: true } },
      where: { id: 'g1' },
    }),
  );
});

it('SHOULD filter the goals of the owners by archived state AND skip the read without owners', async () => {
  spies.goalFindMany.mockResolvedValue([]);

  await setup.findByOwners([{ owner: 'USER', owner_id: 'user-1' }], false);
  expect(spies.goalFindMany).toHaveBeenLastCalledWith(
    expect.objectContaining({
      where: { archived_at: null, OR: [{ owner: 'USER', owner_id: 'user-1' }] },
    }),
  );

  await setup.findByOwners([{ owner: 'USER', owner_id: 'user-1' }], true);
  expect(spies.goalFindMany).toHaveBeenLastCalledWith(
    expect.objectContaining({
      where: { archived_at: { not: null }, OR: [{ owner: 'USER', owner_id: 'user-1' }] },
    }),
  );

  await expect(setup.findByOwners([])).resolves.toEqual([]);
  expect(spies.goalFindMany).toHaveBeenCalledTimes(2);
});

it('SHOULD read by id and ids, the active goals, count and delete by owner', async () => {
  spies.goalFindMany.mockResolvedValue([]);
  spies.goalFindUnique.mockResolvedValue(null);
  spies.goalCount.mockResolvedValue(2);
  spies.goalDeleteMany.mockResolvedValue({ count: 3 });

  await expect(setup.findById('g1')).resolves.toBeNull();
  await expect(setup.findByIds([])).resolves.toEqual([]);
  await setup.findByIds(['g1']);
  await setup.findActive();
  expect(spies.goalFindMany).toHaveBeenLastCalledWith(
    expect.objectContaining({ where: { archived_at: null } }),
  );
  await expect(setup.count('USER', 'user-1')).resolves.toBe(2);
  await expect(setup.deleteByOwner('USER', 'user-1')).resolves.toBe(3);
  await setup.deleteById('g1');
  expect(spies.goalDeleteMany).toHaveBeenLastCalledWith({ where: { id: 'g1' } });
});

it('SHOULD read the months from a month AND the unfrozen ones before a month', async () => {
  spies.monthFindMany.mockResolvedValue([]);
  const from = new Date('2026-01-01T00:00:00.000Z');

  await setup.findMonths(['g1'], from);
  expect(spies.monthFindMany).toHaveBeenLastCalledWith(
    expect.objectContaining({ where: { goal_id: { in: ['g1'] }, month: { gte: from } } }),
  );
  await expect(setup.findMonths([], from)).resolves.toEqual([]);

  await setup.findUnfrozenMonths(from);
  expect(spies.monthFindMany).toHaveBeenLastCalledWith(
    expect.objectContaining({ where: { came_in: null, month: { lt: from } } }),
  );
  await setup.findUnfrozenMonths(from, ['g1']);
  expect(spies.monthFindMany).toHaveBeenLastCalledWith(
    expect.objectContaining({
      where: { came_in: null, goal_id: { in: ['g1'] }, month: { lt: from } },
    }),
  );
  await expect(setup.findUnfrozenMonths(from, [])).resolves.toEqual([]);
});

it('SHOULD freeze a month only while it is not frozen AND upsert, skip a month', async () => {
  const month = new Date('2026-12-01T00:00:00.000Z');

  await setup.freezeMonth('g1', month, BigInt(5000));
  expect(spies.monthUpdateMany).toHaveBeenLastCalledWith({
    data: { came_in: BigInt(5000) },
    where: { came_in: null, goal_id: 'g1', month },
  });

  await setup.setSkipped('g1', month, true);
  expect(spies.monthUpdateMany).toHaveBeenLastCalledWith({
    data: { skipped: true },
    where: { goal_id: 'g1', month },
  });

  await setup.upsertMonth({
    goal_id: 'g1',
    month,
    needed: BigInt(30000),
    saved_at_start: BigInt(90000),
  });
  expect(spies.monthUpsert).toHaveBeenCalledWith({
    create: { goal_id: 'g1', month, needed: BigInt(30000), saved_at_start: BigInt(90000) },
    update: { needed: BigInt(30000), saved_at_start: BigInt(90000) },
    where: { goal_id_month: { goal_id: 'g1', month } },
  });
});
