import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { RoutinePointsDatasource } from './index';

export const order: string[] = [];
export const spies = {
  executeRaw: jest.fn(),
  queryRaw: jest.fn(),
  redemptionAggregate: jest.fn(),
  redemptionCreate: jest.fn(),
  redemptionDeleteMany: jest.fn(),
  redemptionFindMany: jest.fn(),
  redemptionFindUnique: jest.fn(),
  redemptionGroupBy: jest.fn(),
  redemptionUpdate: jest.fn(),
  redemptionUpdateMany: jest.fn(),
  rewardAggregate: jest.fn(),
  rewardCount: jest.fn(),
  rewardCreate: jest.fn(),
  rewardDeleteMany: jest.fn(),
  rewardFindFirst: jest.fn(),
  rewardFindMany: jest.fn(),
  rewardFindUnique: jest.fn(),
  rewardUpdate: jest.fn(),
  settingsDeleteMany: jest.fn(),
  settingsFindMany: jest.fn(),
  settingsFindUniqueOrThrow: jest.fn(),
  settingsUpdate: jest.fn(),
  settingsUpsert: jest.fn(),
};

const client = {
  $executeRaw: spies.executeRaw,
  $queryRaw: (...args: unknown[]) => {
    order.push('query');

    return spies.queryRaw(...args);
  },
  $transaction: jest.fn(),
  routinePointsSettings: {
    deleteMany: spies.settingsDeleteMany,
    findMany: spies.settingsFindMany,
    findUniqueOrThrow: spies.settingsFindUniqueOrThrow,
    update: spies.settingsUpdate,
    upsert: (...args: unknown[]) => {
      order.push('upsert');

      return spies.settingsUpsert(...args);
    },
  },
  routineReward: {
    aggregate: spies.rewardAggregate,
    count: spies.rewardCount,
    create: spies.rewardCreate,
    deleteMany: spies.rewardDeleteMany,
    findFirst: spies.rewardFindFirst,
    findMany: spies.rewardFindMany,
    findUnique: spies.rewardFindUnique,
    update: spies.rewardUpdate,
  },
  routineRewardRedemption: {
    create: spies.redemptionCreate,
    deleteMany: spies.redemptionDeleteMany,
    findMany: spies.redemptionFindMany,
    findUnique: spies.redemptionFindUnique,
    groupBy: spies.redemptionGroupBy,
    update: spies.redemptionUpdate,
    updateMany: spies.redemptionUpdateMany,
  },
};

export async function setup(): Promise<RoutinePointsDatasource> {
  jest.resetAllMocks();
  order.length = 0;
  client.$transaction.mockImplementation(async (work: (tx: unknown) => Promise<unknown>) => {
    order.push('transaction');

    return work(client);
  });

  const module = await Test.createTestingModule({
    providers: [RoutinePointsDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  return module.get(RoutinePointsDatasource);
}
