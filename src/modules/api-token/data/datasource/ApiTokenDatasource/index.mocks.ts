import { Test } from '@nestjs/testing';

import { ApiToken } from '@db/client';
import { Database } from '@shared/infra/db/Database';

import { ApiTokenDatasource } from './index';

// region Mocks

const createdAt = new Date('2026-12-16T12:00:00.000Z');
const rowMock: ApiToken = {
  created_at: createdAt,
  default_account_id: null,
  default_credit_card_id: null,
  expires_at: null,
  id: 'token-1',
  last_used_at: null,
  name: 'iPhone Wallet',
  owner: 'USER',
  owner_id: 'user-1',
  prefix: 'Ab12',
  revoked_at: null,
  scope: 'FINANCE_INBOX_CREATE',
  token_hash: 'a'.repeat(64),
  user_id: 'user-1',
};
const now = new Date('2026-12-17T12:00:00.000Z');

// endregion Mocks

// region Spies

const countSpy = jest.fn();
const createSpy = jest.fn();
const deleteManySpy = jest.fn();
const findFirstSpy = jest.fn();
const findManySpy = jest.fn();
const findUniqueSpy = jest.fn();
const updateSpy = jest.fn();
const updateManySpy = jest.fn();

// endregion Spies

const databaseMock = {
  client: {
    apiToken: {
      count: countSpy,
      create: createSpy,
      deleteMany: deleteManySpy,
      findFirst: findFirstSpy,
      findMany: findManySpy,
      findUnique: findUniqueSpy,
      update: updateSpy,
      updateMany: updateManySpy,
    },
  },
} as unknown as Database;

let setup: ApiTokenDatasource;

beforeEach(async () => {
  jest.clearAllMocks();
  countSpy.mockResolvedValue(2);
  createSpy.mockResolvedValue(rowMock);
  deleteManySpy.mockResolvedValue({ count: 3 });
  findFirstSpy.mockResolvedValue(rowMock);
  findManySpy.mockResolvedValue([rowMock]);
  findUniqueSpy.mockResolvedValue(rowMock);
  updateSpy.mockResolvedValue({ ...rowMock, revoked_at: now });
  updateManySpy.mockResolvedValue({ count: 1 });

  const module = await Test.createTestingModule({
    providers: [ApiTokenDatasource, { provide: Database, useValue: databaseMock }],
  }).compile();

  setup = module.get(ApiTokenDatasource);
});

const mocks = { now, row: rowMock };
const spies = {
  count: countSpy,
  create: createSpy,
  deleteMany: deleteManySpy,
  findFirst: findFirstSpy,
  findMany: findManySpy,
  findUnique: findUniqueSpy,
  update: updateSpy,
  updateMany: updateManySpy,
};

export { mocks, setup, spies };
