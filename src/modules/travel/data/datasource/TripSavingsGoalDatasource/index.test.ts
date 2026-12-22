import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';
import { TripSavingsSourceKind } from '@travel/domain/enum';

import { TripSavingsGoalDatasource } from './index';

const spies = {
  goalCreate: jest.fn(),
  goalDeleteMany: jest.fn(),
  goalFindMany: jest.fn(),
  goalFindUnique: jest.fn(),
  goalFindUniqueOrThrow: jest.fn(),
  goalUpdate: jest.fn(),
  goalUpdateMany: jest.fn(),
  sourceCreate: jest.fn(),
  sourceDeleteMany: jest.fn(),
  sourceUpdate: jest.fn(),
};
const client = {
  $transaction: jest.fn(),
  tripSavingsGoal: {
    create: spies.goalCreate,
    deleteMany: spies.goalDeleteMany,
    findMany: spies.goalFindMany,
    findUnique: spies.goalFindUnique,
    findUniqueOrThrow: spies.goalFindUniqueOrThrow,
    update: spies.goalUpdate,
    updateMany: spies.goalUpdateMany,
  },
  tripSavingsGoalSource: {
    create: spies.sourceCreate,
    deleteMany: spies.sourceDeleteMany,
    update: spies.sourceUpdate,
  },
};
const input = {
  deadline: '2027-04-11',
  followBudget: false,
  sources: [
    { accountId: 'acc-1', capAmount: 100000, kind: TripSavingsSourceKind.ACCOUNT },
    { assetId: 'ast-1', capAmount: null, kind: TripSavingsSourceKind.ASSET },
  ],
  targetAmount: 1500000,
};
let setup: TripSavingsGoalDatasource;

beforeEach(async () => {
  jest.resetAllMocks();
  client.$transaction.mockImplementation(async (work: (tx: unknown) => Promise<unknown>) =>
    work(client),
  );

  const module = await Test.createTestingModule({
    providers: [TripSavingsGoalDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  setup = module.get(TripSavingsGoalDatasource);
});

describe('reads and simple writes', () => {
  it('SHOULD read one goal AND the goals of several trips in ONE query (none for no ids)', async () => {
    spies.goalFindUnique.mockResolvedValue({ id: 'g1' });
    spies.goalFindMany.mockResolvedValue([{ id: 'g1' }]);

    await expect(setup.findByTripId('t1')).resolves.toEqual({ id: 'g1' });
    await expect(setup.findByTripIds(['t1', 't2'])).resolves.toEqual([{ id: 'g1' }]);
    await expect(setup.findByTripIds([])).resolves.toEqual([]);
    expect(spies.goalFindMany).toHaveBeenCalledTimes(1);
  });

  it('SHOULD read the goals of the planned, not started trips of the owners in ONE query (spec 168)', async () => {
    spies.goalFindMany.mockResolvedValue([{ id: 'g1' }]);
    const today = new Date('2026-12-03T00:00:00.000Z');

    await expect(setup.findByOwners([{ owner: 'USER', owner_id: 'u1' }], today)).resolves.toEqual([
      { id: 'g1' },
    ]);
    expect(spies.goalFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          trip: {
            OR: [{ owner: 'USER', owner_id: 'u1' }],
            start_date: { gt: today },
            status: { notIn: ['CANCELLED', 'IDEA'] },
          },
        },
      }),
    );
    await expect(setup.findByOwners([], today)).resolves.toEqual([]);
    expect(spies.goalFindMany).toHaveBeenCalledTimes(1);
  });

  it('SHOULD tell whether delete, clear and set touched a goal', async () => {
    spies.goalDeleteMany.mockResolvedValue({ count: 1 });
    spies.goalUpdateMany.mockResolvedValue({ count: 0 });

    await expect(setup.delete('t1')).resolves.toBe(true);
    await expect(setup.clearTransfer('t1')).resolves.toBe(false);
    await expect(setup.setTransfer('t1', 'rec-1')).resolves.toBe(false);
    expect(spies.goalUpdateMany).toHaveBeenLastCalledWith({
      data: { transfer_recurrence_id: 'rec-1' },
      where: { trip_id: 't1' },
    });
  });
});

describe('save', () => {
  it('SHOULD create the goal AND its sources in the order sent', async () => {
    spies.goalFindUnique.mockResolvedValue(null);
    spies.goalCreate.mockResolvedValue({ id: 'g1' });
    spies.goalFindUniqueOrThrow.mockResolvedValue({ id: 'g1', sources: [] });

    const result = await setup.save('t1', input, 'user-1');

    expect(result).toEqual({
      created: true,
      row: { id: 'g1', sources: [] },
      transferUnlinked: false,
    });
    expect(spies.goalCreate.mock.calls[0][0].data).toMatchObject({
      created_by: 'user-1',
      follow_budget: false,
      target_amount: 1500000,
      trip_id: 't1',
    });
    expect(spies.sourceCreate.mock.calls.map(([arg]) => arg.data.position)).toEqual([0, 1]);
  });

  it('SHOULD keep the ids of the unchanged sources, drop the removed ones AND clear the link WHEN its destination left', async () => {
    spies.goalFindUnique.mockResolvedValue({
      id: 'g1',
      recurrence: { to_account_id: 'acc-9' },
      sources: [
        { account_id: 'acc-1', asset_id: null, id: 's1' },
        { account_id: 'acc-9', asset_id: null, id: 's2' },
      ],
      transfer_recurrence_id: 'rec-1',
    });
    spies.goalUpdate.mockResolvedValue({ id: 'g1' });
    spies.goalFindUniqueOrThrow.mockResolvedValue({ id: 'g1' });

    const result = await setup.save('t1', { ...input, followBudget: true }, 'user-1');

    expect(result.created).toBe(false);
    expect(result.transferUnlinked).toBe(true);
    expect(spies.sourceDeleteMany).toHaveBeenCalledWith({ where: { id: { in: ['s2'] } } });
    expect(spies.sourceUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 's1' } }),
    );
    expect(spies.goalUpdate).toHaveBeenCalledWith({
      data: { transfer_recurrence_id: null },
      where: { id: 'g1' },
    });
    expect(spies.goalUpdate.mock.calls[0][0].data.target_amount).toBeNull();
  });

  it('SHOULD keep the link WHEN its destination is still an account source', async () => {
    spies.goalFindUnique.mockResolvedValue({
      id: 'g1',
      recurrence: { to_account_id: 'acc-1' },
      sources: [{ account_id: 'acc-1', asset_id: null, id: 's1' }],
      transfer_recurrence_id: 'rec-1',
    });
    spies.goalUpdate.mockResolvedValue({ id: 'g1' });
    spies.goalFindUniqueOrThrow.mockResolvedValue({ id: 'g1' });

    const result = await setup.save('t1', input, 'user-1');

    expect(result.transferUnlinked).toBe(false);
    expect(spies.goalUpdate).toHaveBeenCalledTimes(1);
  });
});

describe('previewMove', () => {
  const family = { owner: 'FAMILY', owner_id: 'fam-1' };

  it('SHOULD count the sources that are not the family AND the personal link', async () => {
    spies.goalFindUnique.mockResolvedValue({
      recurrence: { owner: 'USER', owner_id: 'user-1' },
      sources: [
        { account: family, asset: null },
        { account: { owner: 'USER', owner_id: 'user-1' }, asset: null },
        { account: null, asset: { owner: 'USER', owner_id: 'user-1' } },
      ],
    });

    await expect(setup.previewMove('t1', 'fam-1')).resolves.toEqual({
      sourcesRemoved: 2,
      transferUnlinked: true,
    });
  });

  it('SHOULD keep a family series AND answer zero without a goal', async () => {
    spies.goalFindUnique.mockResolvedValueOnce({ recurrence: family, sources: [] });
    await expect(setup.previewMove('t1', 'fam-1')).resolves.toEqual({
      sourcesRemoved: 0,
      transferUnlinked: false,
    });

    spies.goalFindUnique.mockResolvedValueOnce(null);
    await expect(setup.previewMove('t1', 'fam-1')).resolves.toEqual({
      sourcesRemoved: 0,
      transferUnlinked: false,
    });
  });
});
