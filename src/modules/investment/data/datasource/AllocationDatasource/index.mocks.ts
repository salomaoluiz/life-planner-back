import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { AllocationDatasource } from './index';

const spies = {
  settingsDeleteMany: jest.fn(),
  settingsFindUnique: jest.fn(),
  settingsUpsert: jest.fn(),
  targetCreateMany: jest.fn(),
  targetDeleteMany: jest.fn(),
  targetFindMany: jest.fn(),
  transaction: jest.fn(),
};

const databaseMock = {
  client: {
    $transaction: spies.transaction,
    investmentAllocationTarget: {
      createMany: spies.targetCreateMany,
      deleteMany: spies.targetDeleteMany,
      findMany: spies.targetFindMany,
    },
    investmentContributionSettings: {
      deleteMany: spies.settingsDeleteMany,
      findUnique: spies.settingsFindUnique,
      upsert: spies.settingsUpsert,
    },
  },
};

async function setup(): Promise<AllocationDatasource> {
  const module = await Test.createTestingModule({
    providers: [AllocationDatasource, { provide: Database, useValue: databaseMock }],
  }).compile();

  return module.get(AllocationDatasource);
}

export { setup, spies };
