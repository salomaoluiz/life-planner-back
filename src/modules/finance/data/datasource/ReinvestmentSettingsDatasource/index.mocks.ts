import { Test } from '@nestjs/testing';

import { ReinvestmentSettingsRow } from '@finance/data/repository/datasource/IReinvestmentSettingsDatasource';
import { Database } from '@shared/infra/db/Database';

import { ReinvestmentSettingsDatasource } from './index';

const rowMock: ReinvestmentSettingsRow = {
  account_id: 'account-1',
  category_id: 'category-1',
  enabled: true,
  owner: 'USER',
  owner_id: 'user-1',
  updated_at: new Date('2026-12-01T10:00:00.000Z'),
};
const spies = {
  deleteMany: jest.fn(),
  findMany: jest.fn(),
  findUnique: jest.fn(),
  upsert: jest.fn(),
};
const databaseMock = {
  client: {
    investmentReinvestmentSettings: {
      deleteMany: spies.deleteMany,
      findMany: spies.findMany,
      findUnique: spies.findUnique,
      upsert: spies.upsert,
    },
  },
} as unknown as Database;

let setup: ReinvestmentSettingsDatasource;

beforeEach(async () => {
  jest.clearAllMocks();
  const module = await Test.createTestingModule({
    providers: [ReinvestmentSettingsDatasource, { provide: Database, useValue: databaseMock }],
  }).compile();

  setup = module.get(ReinvestmentSettingsDatasource);
});

export { mocks, setup, spies };

const mocks = { row: rowMock };
