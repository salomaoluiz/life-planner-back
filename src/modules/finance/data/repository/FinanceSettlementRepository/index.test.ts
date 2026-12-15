import { Test } from '@nestjs/testing';

import { SettlementDirection } from '@finance/domain/entity/SettlementRow';

import { FinanceSettlementRepository } from './index';

const datasource = {
  createRow: jest.fn(),
  deleteRow: jest.fn(),
  findAccount: jest.fn(),
  findCandidates: jest.fn(),
  findLinkFacts: jest.fn(),
  findRow: jest.fn(),
  findRows: jest.fn(),
  linkRow: jest.fn(),
  releaseRow: jest.fn(),
  updateRow: jest.fn(),
};
const factsRow = {
  account_id: 'account-1',
  category: { system_key: null },
  category_id: 'category-1',
  credit_card_id: null,
  currency: 'BRL',
  date: new Date('2027-03-22T00:00:00.000Z'),
  external_lock: null,
  id: 'row-1',
  installment_plan_id: null,
  owner: 'USER',
  owner_id: 'user-1',
  projected: false,
  recurrence_id: null,
  split_id: null,
  stock_purchase_id: null,
  transfer_id: null,
  trip_id: null,
  type: 'INCOME',
  value: 500,
};

let setup: FinanceSettlementRepository;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      FinanceSettlementRepository,
      { provide: 'IFinanceSettlementDatasource', useValue: datasource },
    ],
  }).compile();

  setup = module.get(FinanceSettlementRepository);
});

describe('FinanceSettlementRepository', () => {
  it('SHOULD map the link facts of a plain row', async () => {
    datasource.findLinkFacts.mockResolvedValue({ row: factsRow, settlement: false });

    await expect(setup.findLinkFacts('row-1')).resolves.toMatchObject({
      alreadySettlement: false,
      cardRow: false,
      date: '2027-03-22',
      externalLock: false,
      systemRow: false,
      type: 'INCOME',
    });
  });

  it('SHOULD flag a row already tied to a settlement, a foreign lock AND a system row', async () => {
    datasource.findLinkFacts.mockResolvedValue({
      row: { ...factsRow, category: { system_key: 'TRANSFER_IN' }, external_lock: 'INVESTMENT' },
      settlement: true,
    });

    await expect(setup.findLinkFacts('row-1')).resolves.toMatchObject({
      alreadySettlement: true,
      externalLock: true,
      systemRow: true,
    });
  });

  it('SHOULD treat the settlement lock as already a settlement, not a foreign lock', async () => {
    datasource.findLinkFacts.mockResolvedValue({
      row: { ...factsRow, external_lock: 'TRIP_SETTLEMENT' },
      settlement: false,
    });

    await expect(setup.findLinkFacts('row-1')).resolves.toMatchObject({
      alreadySettlement: true,
      externalLock: false,
    });
  });

  it('SHOULD let a split adjustment row through as a normal row', async () => {
    datasource.findLinkFacts.mockResolvedValue({
      row: { ...factsRow, category: { system_key: 'SPLIT_ADJUSTMENT' } },
      settlement: false,
    });

    await expect(setup.findLinkFacts('row-1')).resolves.toMatchObject({ systemRow: false });
  });

  it('SHOULD answer null facts for an unknown row', async () => {
    datasource.findLinkFacts.mockResolvedValue(null);

    await expect(setup.findLinkFacts('x')).resolves.toBeNull();
  });

  it('SHOULD map accounts, rows AND candidates', async () => {
    datasource.findAccount.mockResolvedValue({
      currency: 'BRL',
      id: 'a',
      name: 'Checking',
      owner: 'USER',
      owner_id: 'user-1',
      status: 'ARCHIVED',
    });
    datasource.findRow.mockResolvedValue({
      account: { name: 'Checking' },
      account_id: 'a',
      id: 'row-1',
      owner: 'USER',
      owner_id: 'user-1',
    });
    datasource.findRows.mockResolvedValue([
      { account: null, account_id: null, id: 'row-2', owner: 'USER', owner_id: 'user-1' },
    ]);
    datasource.findCandidates.mockResolvedValue([
      {
        account: { name: 'Checking' },
        account_id: 'a',
        category: { name: 'Others' },
        category_id: 'c',
        date: new Date('2027-03-22T00:00:00.000Z'),
        description: 'Pix',
        id: 'row-3',
        value: 10,
      },
    ]);

    await expect(setup.findAccount('a')).resolves.toMatchObject({
      archived: true,
      ownerId: 'user-1',
    });
    await expect(setup.findRow('row-1')).resolves.toMatchObject({ accountName: 'Checking' });
    await expect(setup.findRows(['row-2'])).resolves.toEqual([
      { accountId: null, accountName: null, id: 'row-2', owner: 'USER', ownerId: 'user-1' },
    ]);
    await expect(
      setup.findCandidates({
        currency: 'BRL',
        direction: SettlementDirection.IN,
        from: 'a',
        limit: 1,
        owners: [{ owner: 'USER' as never, ownerId: 'user-1' }],
        to: 'b',
        tripId: 't',
      }),
    ).resolves.toEqual([
      {
        accountId: 'a',
        accountName: 'Checking',
        categoryId: 'c',
        categoryName: 'Others',
        date: '2027-03-22',
        description: 'Pix',
        id: 'row-3',
        value: 10,
      },
    ]);
  });

  it('SHOULD answer null for an unknown account AND an unknown row', async () => {
    datasource.findAccount.mockResolvedValue(null);
    datasource.findRow.mockResolvedValue(null);

    await expect(setup.findAccount('x')).resolves.toBeNull();
    await expect(setup.findRow('x')).resolves.toBeNull();
  });

  it('SHOULD delegate the writes', async () => {
    datasource.createRow.mockResolvedValue('row-1');
    datasource.linkRow.mockResolvedValue({ previousCategoryId: 'c' });

    await expect(setup.createRow({} as never)).resolves.toBe('row-1');
    await expect(
      setup.linkRow({ direction: SettlementDirection.IN, id: 'row-1', tripId: 't' }),
    ).resolves.toEqual({ previousCategoryId: 'c' });
    await setup.deleteRow('row-1');
    await setup.releaseRow({ id: 'row-1', previousCategoryId: null });
    await setup.updateRow('row-1', { accountId: 'a', date: 'd', notes: null, value: 1 });

    expect(datasource.deleteRow).toHaveBeenCalledWith('row-1');
    expect(datasource.releaseRow).toHaveBeenCalledWith({ id: 'row-1', previousCategoryId: null });
    expect(datasource.updateRow).toHaveBeenCalledWith('row-1', {
      accountId: 'a',
      date: 'd',
      notes: null,
      value: 1,
    });
  });
});
