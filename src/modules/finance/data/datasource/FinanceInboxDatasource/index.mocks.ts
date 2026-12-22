import { Test } from '@nestjs/testing';

import { FinanceInboxItemWithToken } from '@finance/data/repository/datasource/IFinanceInboxDatasource';
import { Database } from '@shared/infra/db/Database';

import { FinanceInboxDatasource } from './index';

// region Mocks

const date = new Date('2026-12-16T00:00:00.000Z');
const rowMock: FinanceInboxItemWithToken = {
  account_id: null,
  amount: 1234,
  asset_id: null,
  category_id: null,
  created_at: new Date('2026-12-16T15:02:11.000Z'),
  created_by: null,
  credit_card_id: 'card-1',
  currency: 'BRL',
  date,
  dedup_key: null,
  description: 'Bakery',
  discarded_amount: null,
  discarded_at: null,
  discarded_by: null,
  financing_id: null,
  goal_id: null,
  id: 'inbox-1',
  kind: 'EXPENSE',
  missing_fx_count: 0,
  month: null,
  owner: 'USER',
  owner_id: 'user-1',
  recorded_at: null,
  recorded_by: null,
  source: 'API',
  source_text: 'Blue card',
  status: 'OPEN',
  to_account_id: null,
  token: { name: 'iPhone Wallet' },
  token_id: 'token-1',
  transaction_id: null,
  updated_at: new Date('2026-12-16T15:02:11.000Z'),
};
const ownersMock = [{ owner: 'USER' as const, owner_id: 'user-1' }];
const includeMock = { token: { select: { name: true } } };

// endregion Mocks

// region Spies

const countSpy = jest.fn();
const createSpy = jest.fn();
const deleteManySpy = jest.fn();
const findFirstSpy = jest.fn();
const findManySpy = jest.fn();
const findUniqueSpy = jest.fn();
const queryRawSpy = jest.fn();
const updateSpy = jest.fn();

// endregion Spies

const databaseMock = {
  client: {
    $queryRaw: queryRawSpy,
    financeInboxItem: {
      count: countSpy,
      create: createSpy,
      deleteMany: deleteManySpy,
      findFirst: findFirstSpy,
      findMany: findManySpy,
      findUnique: findUniqueSpy,
      update: updateSpy,
    },
  },
} as unknown as Database;

let setup: FinanceInboxDatasource;

beforeEach(async () => {
  jest.clearAllMocks();

  const module = await Test.createTestingModule({
    providers: [FinanceInboxDatasource, { provide: Database, useValue: databaseMock }],
  }).compile();

  setup = module.get(FinanceInboxDatasource);
});

const mocks = { date, include: includeMock, owners: ownersMock, row: rowMock };
const spies = {
  count: countSpy,
  create: createSpy,
  deleteMany: deleteManySpy,
  findFirst: findFirstSpy,
  findMany: findManySpy,
  findUnique: findUniqueSpy,
  queryRaw: queryRawSpy,
  update: updateSpy,
};

export { mocks, setup, spies };
