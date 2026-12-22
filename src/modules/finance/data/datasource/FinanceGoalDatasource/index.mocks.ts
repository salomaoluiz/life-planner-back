import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { FinanceGoalDatasource } from './index';

const spies = {
  goalCount: jest.fn(),
  goalCreate: jest.fn(),
  goalDeleteMany: jest.fn(),
  goalFindMany: jest.fn(),
  goalFindUnique: jest.fn(),
  goalUpdate: jest.fn(),
  monthFindMany: jest.fn(),
  monthUpdateMany: jest.fn(),
  monthUpsert: jest.fn(),
};
const databaseMock = {
  client: {
    financeGoal: {
      count: spies.goalCount,
      create: spies.goalCreate,
      deleteMany: spies.goalDeleteMany,
      findMany: spies.goalFindMany,
      findUnique: spies.goalFindUnique,
      update: spies.goalUpdate,
    },
    financeGoalMonth: {
      findMany: spies.monthFindMany,
      updateMany: spies.monthUpdateMany,
      upsert: spies.monthUpsert,
    },
  },
} as unknown as Database;

let setup: FinanceGoalDatasource;

beforeEach(async () => {
  jest.clearAllMocks();
  const module = await Test.createTestingModule({
    providers: [FinanceGoalDatasource, { provide: Database, useValue: databaseMock }],
  }).compile();

  setup = module.get(FinanceGoalDatasource);
});

export { setup, spies };
