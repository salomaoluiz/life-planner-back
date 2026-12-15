import { Test } from '@nestjs/testing';

import { SettlementDirection } from '@finance/domain/entity/SettlementRow';
import { Database } from '@shared/infra/db/Database';

import { FinanceSettlementDatasource } from './index';

const spies = {
  accountFindUnique: jest.fn(),
  accountFindUniqueOrThrow: jest.fn(),
  accountUpdate: jest.fn(),
  categoryFindFirst: jest.fn(),
  queryRaw: jest.fn(),
  settlementFindFirst: jest.fn(),
  txCreate: jest.fn(),
  txDelete: jest.fn(),
  txFindMany: jest.fn(),
  txFindUnique: jest.fn(),
  txFindUniqueOrThrow: jest.fn(),
  txUpdate: jest.fn(),
};
const client = {
  $queryRaw: spies.queryRaw,
  $transaction: async (callback: (tx: unknown) => unknown) => callback(client),
  financialAccount: {
    findUnique: spies.accountFindUnique,
    findUniqueOrThrow: spies.accountFindUniqueOrThrow,
    update: spies.accountUpdate,
  },
  financialCategory: { findFirst: spies.categoryFindFirst },
  financialTransaction: {
    create: spies.txCreate,
    delete: spies.txDelete,
    findMany: spies.txFindMany,
    findUnique: spies.txFindUnique,
    findUniqueOrThrow: spies.txFindUniqueOrThrow,
    update: spies.txUpdate,
  },
  tripSettlement: { findFirst: spies.settlementFindFirst },
};
const IN_ID = '00000000-0000-4000-8000-00000000000c';
const OUT_ID = '00000000-0000-4000-8000-00000000000d';

let setup: FinanceSettlementDatasource;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [FinanceSettlementDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  setup = module.get(FinanceSettlementDatasource);
});

describe('FinanceSettlementDatasource', () => {
  it('SHOULD create an income row with the settlement category, the lock, the trip AND move the ledger', async () => {
    spies.accountFindUniqueOrThrow.mockResolvedValue({
      currency: 'BRL',
      owner: 'USER',
      owner_id: 'user-1',
    });
    spies.txCreate.mockResolvedValue({ id: 'row-1' });

    await expect(
      setup.createRow({
        accountId: 'account-1',
        date: '2027-03-22',
        description: 'Settlement · Ana',
        direction: SettlementDirection.IN,
        notes: null,
        tripId: 'trip-1',
        value: 50000,
      }),
    ).resolves.toBe('row-1');
    expect(spies.txCreate.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        category_id: IN_ID,
        external_lock: 'TRIP_SETTLEMENT',
        paid: true,
        trip_id: 'trip-1',
        type: 'INCOME',
        value: 50000,
      }),
    );
    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: 50000 } },
      where: { id: 'account-1' },
    });
  });

  it('SHOULD create an expense row WHEN the household pays', async () => {
    spies.accountFindUniqueOrThrow.mockResolvedValue({
      currency: 'BRL',
      owner: 'USER',
      owner_id: 'user-1',
    });
    spies.txCreate.mockResolvedValue({ id: 'row-2' });

    await setup.createRow({
      accountId: 'account-1',
      date: '2027-03-22',
      description: 'x',
      direction: SettlementDirection.OUT,
      notes: 'n',
      tripId: 'trip-1',
      value: 100,
    });

    expect(spies.txCreate.mock.calls[0][0].data).toEqual(
      expect.objectContaining({ category_id: OUT_ID, type: 'EXPENSE' }),
    );
    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: -100 } },
      where: { id: 'account-1' },
    });
  });

  it('SHOULD delete the row AND reverse the ledger', async () => {
    spies.txFindUnique.mockResolvedValue({
      account_id: 'account-1',
      paid: true,
      type: 'INCOME',
      value: 500,
    });

    await setup.deleteRow('row-1');

    expect(spies.txDelete).toHaveBeenCalledWith({ where: { id: 'row-1' } });
    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: -500 } },
      where: { id: 'account-1' },
    });
  });

  it('SHOULD do nothing WHEN the row to delete is gone', async () => {
    spies.txFindUnique.mockResolvedValue(null);

    await setup.deleteRow('row-1');

    expect(spies.txDelete).not.toHaveBeenCalled();
  });

  it('SHOULD update the row AND move the ledger between accounts', async () => {
    spies.txFindUniqueOrThrow.mockResolvedValue({
      account_id: 'account-1',
      paid: true,
      type: 'INCOME',
      value: 500,
    });
    spies.accountFindUniqueOrThrow.mockResolvedValue({
      currency: 'BRL',
      owner: 'USER',
      owner_id: 'user-1',
    });

    await setup.updateRow('row-1', {
      accountId: 'account-2',
      date: '2027-03-23',
      notes: null,
      value: 700,
    });

    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: -500 } },
      where: { id: 'account-1' },
    });
    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: 700 } },
      where: { id: 'account-2' },
    });
  });

  it('SHOULD link a row: category, trip AND lock, remembering the old category', async () => {
    spies.txFindUniqueOrThrow.mockResolvedValue({ category_id: 'category-1' });

    await expect(
      setup.linkRow({ direction: SettlementDirection.IN, id: 'row-1', tripId: 'trip-1' }),
    ).resolves.toEqual({ previousCategoryId: 'category-1' });
    expect(spies.txUpdate).toHaveBeenCalledWith({
      data: { category_id: IN_ID, external_lock: 'TRIP_SETTLEMENT', trip_id: 'trip-1' },
      where: { id: 'row-1' },
    });
  });

  it('SHOULD release a row to its previous category WHEN it is still active', async () => {
    spies.categoryFindFirst.mockResolvedValue({ id: 'category-1' });

    await setup.releaseRow({ id: 'row-1', previousCategoryId: 'category-1' });

    expect(spies.txUpdate).toHaveBeenCalledWith({
      data: { category_id: 'category-1', external_lock: null },
      where: { id: 'row-1' },
    });
  });

  it('SHOULD only drop the lock WHEN the previous category is gone', async () => {
    spies.categoryFindFirst.mockResolvedValue(null);

    await setup.releaseRow({ id: 'row-1', previousCategoryId: 'category-1' });

    expect(spies.txUpdate).toHaveBeenCalledWith({
      data: { external_lock: null },
      where: { id: 'row-1' },
    });
  });

  it('SHOULD read the account, the link facts, the rows AND the candidates', async () => {
    spies.txFindUnique.mockResolvedValue({ id: 'row-1' });
    spies.settlementFindFirst.mockResolvedValue({ id: 's-1' });
    spies.txFindMany.mockResolvedValue([]);

    await setup.findAccount('account-1');
    await expect(setup.findLinkFacts('row-1')).resolves.toEqual({
      row: { id: 'row-1' },
      settlement: true,
    });
    await setup.findRow('row-1');
    await expect(setup.findRows([])).resolves.toEqual([]);
    await setup.findRows(['row-1']);
    await expect(
      setup.findCandidates({
        currency: 'BRL',
        direction: SettlementDirection.IN,
        from: '2027-02-22',
        limit: 50,
        owners: [],
        to: '2027-04-23',
        tripId: 'trip-1',
      }),
    ).resolves.toEqual([]);
    await setup.findCandidates({
      currency: 'BRL',
      direction: SettlementDirection.OUT,
      from: '2027-02-22',
      limit: 50,
      owners: [{ owner: 'USER', ownerId: 'user-1' }],
      to: '2027-04-23',
      tripId: 'trip-1',
    });

    expect(spies.txFindMany).toHaveBeenCalledTimes(2);
    expect(spies.txFindMany.mock.calls[1][0].where).toEqual(
      expect.objectContaining({ external_lock: null, type: 'EXPENSE' }),
    );
  });

  it('SHOULD answer no link facts for an unknown row', async () => {
    spies.txFindUnique.mockResolvedValue(null);
    spies.settlementFindFirst.mockResolvedValue(null);

    await expect(setup.findLinkFacts('x')).resolves.toBeNull();
  });
});
