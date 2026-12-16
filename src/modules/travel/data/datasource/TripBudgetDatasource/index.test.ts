import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { TripBudgetDatasource } from './index';

const spies = {
  budgetDeleteMany: jest.fn(),
  budgetFindMany: jest.fn(),
  budgetFindUnique: jest.fn(),
  budgetFindUniqueOrThrow: jest.fn(),
  budgetUpsert: jest.fn(),
  goalUpdateMany: jest.fn(),
  lineCreateMany: jest.fn(),
  lineDeleteMany: jest.fn(),
};
const client = {
  $transaction: jest.fn(),
  tripBudget: {
    deleteMany: spies.budgetDeleteMany,
    findMany: spies.budgetFindMany,
    findUnique: spies.budgetFindUnique,
    findUniqueOrThrow: spies.budgetFindUniqueOrThrow,
    upsert: spies.budgetUpsert,
  },
  tripBudgetLine: { createMany: spies.lineCreateMany, deleteMany: spies.lineDeleteMany },
  tripSavingsGoal: { updateMany: spies.goalUpdateMany },
};

let setup: TripBudgetDatasource;

beforeEach(async () => {
  jest.resetAllMocks();
  client.$transaction.mockImplementation(async (work: (tx: unknown) => Promise<unknown>) =>
    work(client),
  );

  const module = await Test.createTestingModule({
    providers: [TripBudgetDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  setup = module.get(TripBudgetDatasource);
});

describe('findByTripId', () => {
  it('SHOULD read the budget with its lines in order', async () => {
    spies.budgetFindUnique.mockResolvedValue({ trip_id: 't1' });

    await expect(setup.findByTripId('t1')).resolves.toEqual({ trip_id: 't1' });
    expect(spies.budgetFindUnique).toHaveBeenCalledWith({
      include: { lines: { orderBy: { position: 'asc' } } },
      where: { trip_id: 't1' },
    });
  });
});

describe('delete', () => {
  it('SHOULD freeze the target of a goal that follows the budget with the total before the delete (spec 161 FR 3)', async () => {
    spies.budgetFindUnique.mockResolvedValue({
      lines: [{ amount: 1000n }, { amount: 500n }],
      other_amount: 250n,
    });
    spies.budgetDeleteMany.mockResolvedValue({ count: 1 });

    await expect(setup.delete('t1')).resolves.toBe(true);
    expect(spies.goalUpdateMany).toHaveBeenCalledWith({
      data: { follow_budget: false, target_amount: 1750n },
      where: { follow_budget: true, trip_id: 't1' },
    });
  });

  it('SHOULD answer false WHEN there is no budget AND not touch the goal', async () => {
    spies.budgetFindUnique.mockResolvedValue(null);

    await expect(setup.delete('t1')).resolves.toBe(false);
    expect(spies.goalUpdateMany).not.toHaveBeenCalled();
    expect(spies.budgetDeleteMany).not.toHaveBeenCalled();
  });

  it('SHOULD not freeze a zero total', async () => {
    spies.budgetFindUnique.mockResolvedValue({ lines: [], other_amount: null });
    spies.budgetDeleteMany.mockResolvedValue({ count: 1 });

    await setup.delete('t1');

    expect(spies.goalUpdateMany).not.toHaveBeenCalled();
  });
});

describe('save', () => {
  it('SHOULD replace the lines in the order sent AND flag the first save as created', async () => {
    spies.budgetFindUnique.mockResolvedValue(null);
    spies.budgetFindUniqueOrThrow.mockResolvedValue({ trip_id: 't1' });

    const result = await setup.save('t1', {
      lines: [
        { amount: 100, categoryId: 'a', inDaily: true },
        { amount: 200, categoryId: 'b', inDaily: false },
      ],
      otherAmount: 50,
      otherInDaily: false,
    });

    expect(result).toEqual({ created: true, row: { trip_id: 't1' } });
    expect(spies.budgetUpsert).toHaveBeenCalledWith({
      create: { other_amount: 50, other_in_daily: false, trip_id: 't1' },
      update: { other_amount: 50, other_in_daily: false },
      where: { trip_id: 't1' },
    });
    expect(spies.lineDeleteMany).toHaveBeenCalledWith({ where: { trip_id: 't1' } });
    expect(spies.lineCreateMany).toHaveBeenCalledWith({
      data: [
        { amount: 100, category_id: 'a', in_daily: true, position: 0, trip_id: 't1' },
        { amount: 200, category_id: 'b', in_daily: false, position: 1, trip_id: 't1' },
      ],
    });
  });

  it('SHOULD not flag created WHEN the budget already exists', async () => {
    spies.budgetFindUnique.mockResolvedValue({ trip_id: 't1' });
    spies.budgetFindUniqueOrThrow.mockResolvedValue({ trip_id: 't1' });

    const result = await setup.save('t1', { lines: [], otherAmount: 10, otherInDaily: true });

    expect(result.created).toBe(false);
  });

  it('SHOULD read the budgets of several trips with ONE query (spec 148)', async () => {
    spies.budgetFindMany.mockResolvedValue([{ trip_id: 't1' }]);

    await expect(setup.findByTripIds(['t1', 't2'])).resolves.toEqual([{ trip_id: 't1' }]);
    expect(spies.budgetFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { trip_id: { in: ['t1', 't2'] } } }),
    );
  });
});
