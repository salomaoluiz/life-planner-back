import { Test } from '@nestjs/testing';

import { FinanceGoalRepository } from './index';

const row = {
  archived_at: null,
  color: null,
  created_at: new Date('2026-12-03T10:00:00.000Z'),
  created_by: null,
  currency: 'BRL',
  deadline_month: new Date('2027-06-01T00:00:00.000Z'),
  icon: null,
  id: 'goal-1',
  item_day: 1,
  name: 'Printer',
  notes: null,
  origin_account_id: null,
  owner: 'USER',
  owner_id: 'user-1',
  sources: [],
  target: BigInt(300000),
  updated_at: new Date('2026-12-03T10:00:00.000Z'),
};
const datasource = {
  count: jest.fn(),
  create: jest.fn(),
  deleteById: jest.fn(),
  deleteByOwner: jest.fn(),
  findActive: jest.fn(),
  findById: jest.fn(),
  findByIds: jest.fn(),
  findByOwners: jest.fn(),
  findMonths: jest.fn(),
  findUnfrozenMonths: jest.fn(),
  freezeMonth: jest.fn(),
  setSkipped: jest.fn(),
  update: jest.fn(),
  upsertMonth: jest.fn(),
};
const owners = [{ owner: 'USER' as never, ownerId: 'user-1' }];
let setup: FinanceGoalRepository;

beforeEach(async () => {
  jest.clearAllMocks();
  const module = await Test.createTestingModule({
    providers: [FinanceGoalRepository, { provide: 'IFinanceGoalDatasource', useValue: datasource }],
  }).compile();

  setup = module.get(FinanceGoalRepository);
});

it('SHOULD create with BigInt cents, a first-day deadline and the sources in position order', async () => {
  datasource.create.mockResolvedValue(row);

  const goal = await setup.createGoal({
    deadlineMonth: '2027-06',
    itemDay: 1,
    name: 'Printer',
    owner: 'USER' as never,
    ownerId: 'user-1',
    sources: [
      { accountId: 'a1', baseline: 400000, kind: 'ACCOUNT', mode: 'SINCE_START' },
      { assetId: 'x1', cap: 5000, kind: 'ASSET', mode: 'WHOLE_BALANCE' },
    ],
    target: 300000,
  });

  expect(goal.id).toBe('goal-1');
  expect(datasource.create).toHaveBeenCalledWith(
    expect.objectContaining({
      deadline_month: new Date('2027-06-01T00:00:00.000Z'),
      sources: [
        expect.objectContaining({
          account_id: 'a1',
          baseline: BigInt(400000),
          cap: null,
          position: 0,
        }),
        expect.objectContaining({ asset_id: 'x1', baseline: null, cap: BigInt(5000), position: 1 }),
      ],
      target: BigInt(300000),
    }),
  );
});

it('SHOULD translate the update, keeping undefined columns undefined', async () => {
  datasource.update.mockResolvedValue(row);

  await setup.updateGoal('goal-1', { deadlineMonth: '2027-09', target: 400000 });

  expect(datasource.update).toHaveBeenCalledWith(
    'goal-1',
    expect.objectContaining({
      deadline_month: new Date('2027-09-01T00:00:00.000Z'),
      name: undefined,
      sources: undefined,
      target: BigInt(400000),
    }),
  );
});

it('SHOULD map the status filter to the archived flag', async () => {
  datasource.findByOwners.mockResolvedValue([row]);

  await setup.findGoalsByOwners(owners);
  expect(datasource.findByOwners).toHaveBeenLastCalledWith(
    [{ owner: 'USER', owner_id: 'user-1' }],
    undefined,
  );
  await setup.findGoalsByOwners(owners, 'ARCHIVED');
  expect(datasource.findByOwners).toHaveBeenLastCalledWith(expect.anything(), true);
  await setup.findGoalsByOwners(owners, 'ACTIVE');
  expect(datasource.findByOwners).toHaveBeenLastCalledWith(expect.anything(), false);
});

it('SHOULD read one goal, the active ones and by ids, mapping to entities', async () => {
  datasource.findById.mockResolvedValueOnce(row).mockResolvedValueOnce(null);
  datasource.findActive.mockResolvedValue([row]);
  datasource.findByIds.mockResolvedValue([row]);

  await expect(setup.findGoalById('goal-1')).resolves.toMatchObject({ id: 'goal-1' });
  await expect(setup.findGoalById('none')).resolves.toBeUndefined();
  await expect(setup.findActiveGoals()).resolves.toHaveLength(1);
  await expect(setup.findGoalsByIds(['goal-1'])).resolves.toHaveLength(1);
});

it('SHOULD read, freeze, skip and upsert months with first-day dates and BigInt cents', async () => {
  datasource.findMonths.mockResolvedValue([]);
  datasource.findUnfrozenMonths.mockResolvedValue([]);

  await setup.findGoalMonths(['goal-1'], '2026-12');
  expect(datasource.findMonths).toHaveBeenCalledWith(
    ['goal-1'],
    new Date('2026-12-01T00:00:00.000Z'),
  );
  await setup.findUnfrozenGoalMonths('2027-01', ['goal-1']);
  expect(datasource.findUnfrozenMonths).toHaveBeenCalledWith(new Date('2027-01-01T00:00:00.000Z'), [
    'goal-1',
  ]);
  await setup.freezeGoalMonth({ cameIn: 34000, goalId: 'goal-1', month: '2026-12' });
  expect(datasource.freezeMonth).toHaveBeenCalledWith(
    'goal-1',
    new Date('2026-12-01T00:00:00.000Z'),
    BigInt(34000),
  );
  await setup.setGoalMonthSkipped('goal-1', '2026-12', true);
  expect(datasource.setSkipped).toHaveBeenCalledWith(
    'goal-1',
    new Date('2026-12-01T00:00:00.000Z'),
    true,
  );
  await setup.upsertGoalMonth({
    goalId: 'goal-1',
    month: '2026-12',
    needed: 30000,
    savedAtStart: 90000,
  });
  expect(datasource.upsertMonth).toHaveBeenCalledWith({
    goal_id: 'goal-1',
    month: new Date('2026-12-01T00:00:00.000Z'),
    needed: BigInt(30000),
    saved_at_start: BigInt(90000),
  });
});

it('SHOULD count, delete and delete by owner', async () => {
  datasource.count.mockResolvedValue(2);
  datasource.deleteByOwner.mockResolvedValue(2);

  await expect(setup.countGoalsByOwner(owners[0])).resolves.toBe(2);
  await expect(setup.deleteGoalsByOwner(owners[0])).resolves.toBe(2);
  await setup.deleteGoal('goal-1');
  expect(datasource.deleteById).toHaveBeenCalledWith('goal-1');
});
