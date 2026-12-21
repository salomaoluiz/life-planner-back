import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { FinanceFinancingDatasource } from './index';

const spies = {
  eventCreate: jest.fn(),
  eventDeleteMany: jest.fn(),
  eventFindMany: jest.fn(),
  eventFindUnique: jest.fn(),
  financingCount: jest.fn(),
  financingCreate: jest.fn(),
  financingDeleteMany: jest.fn(),
  financingFindMany: jest.fn(),
  financingFindUnique: jest.fn(),
  financingUpdate: jest.fn(),
  transactionFindMany: jest.fn(),
  transactionFindUnique: jest.fn(),
  transactionUpdateMany: jest.fn(),
};
const databaseMock = {
  client: {
    financialFinancing: {
      count: spies.financingCount,
      create: spies.financingCreate,
      deleteMany: spies.financingDeleteMany,
      findMany: spies.financingFindMany,
      findUnique: spies.financingFindUnique,
      update: spies.financingUpdate,
    },
    financialFinancingEvent: {
      create: spies.eventCreate,
      deleteMany: spies.eventDeleteMany,
      findMany: spies.eventFindMany,
      findUnique: spies.eventFindUnique,
    },
    financialTransaction: {
      findMany: spies.transactionFindMany,
      findUnique: spies.transactionFindUnique,
      updateMany: spies.transactionUpdateMany,
    },
  },
} as unknown as Database;

let setup: FinanceFinancingDatasource;

beforeEach(async () => {
  jest.clearAllMocks();
  const module = await Test.createTestingModule({
    providers: [FinanceFinancingDatasource, { provide: Database, useValue: databaseMock }],
  }).compile();

  setup = module.get(FinanceFinancingDatasource);
});

export { setup, spies };
