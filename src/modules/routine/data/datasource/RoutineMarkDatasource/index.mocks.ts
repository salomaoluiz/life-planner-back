import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { RoutineMarkDatasource } from './index';

// Every call of the client, in order, so a test can assert that the lock comes first.
export const order: string[] = [];
export const spies = {
  markCount: jest.fn(),
  markCreateMany: jest.fn(),
  markDeleteMany: jest.fn(),
  markFindFirst: jest.fn(),
  markFindMany: jest.fn(),
  markFindUnique: jest.fn(),
  markGroupBy: jest.fn(),
  markUpdateMany: jest.fn(),
  markUpsert: jest.fn(),
  overrideFindMany: jest.fn(),
  overrideFindUnique: jest.fn(),
  queryRaw: jest.fn(),
  requestUpdateMany: jest.fn(),
  taskFindMany: jest.fn(),
  taskFindUnique: jest.fn(),
};

const client = {
  $queryRaw: (...args: unknown[]) => {
    order.push('lock');

    return spies.queryRaw(...args);
  },
  $transaction: jest.fn(),
  routineSwapRequest: { updateMany: spies.requestUpdateMany },
  routineTask: { findMany: spies.taskFindMany, findUnique: spies.taskFindUnique },
  routineTaskMark: {
    count: (...args: unknown[]) => {
      order.push('count');

      return spies.markCount(...args);
    },
    createManyAndReturn: (...args: unknown[]) => {
      order.push('createMany');

      return spies.markCreateMany(...args);
    },
    deleteMany: spies.markDeleteMany,
    findFirst: spies.markFindFirst,
    findMany: spies.markFindMany,
    findUnique: spies.markFindUnique,
    groupBy: spies.markGroupBy,
    updateMany: spies.markUpdateMany,
    upsert: (...args: unknown[]) => {
      order.push('upsert');

      return spies.markUpsert(...args);
    },
  },
  routineTaskTurnOverride: {
    findMany: spies.overrideFindMany,
    findUnique: spies.overrideFindUnique,
  },
};

export async function setup(): Promise<RoutineMarkDatasource> {
  jest.resetAllMocks();
  order.length = 0;
  client.$transaction.mockImplementation(async (work: (tx: unknown) => Promise<unknown>) => {
    order.push('transaction');

    return work(client);
  });

  const module = await Test.createTestingModule({
    providers: [RoutineMarkDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  return module.get(RoutineMarkDatasource);
}
