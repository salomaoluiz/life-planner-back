import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { RoutineSwapDatasource } from './index';

export const order: string[] = [];
export const spies = {
  dismissalDeleteMany: jest.fn(),
  dismissalFindMany: jest.fn(),
  dismissalUpsert: jest.fn(),
  markFindUnique: jest.fn(),
  overrideDeleteMany: jest.fn(),
  overrideFindMany: jest.fn(),
  overrideFindUnique: jest.fn(),
  overrideUpsert: jest.fn(),
  queryRaw: jest.fn(),
  requestCreate: jest.fn(),
  requestDeleteMany: jest.fn(),
  requestFindMany: jest.fn(),
  requestFindUnique: jest.fn(),
  requestUpdate: jest.fn(),
  requestUpdateMany: jest.fn(),
  taskFindMany: jest.fn(),
};

const client = {
  $queryRaw: (...args: unknown[]) => {
    order.push('lock');

    return spies.queryRaw(...args);
  },
  $transaction: jest.fn(),
  routineSwapRequest: {
    create: (...args: unknown[]) => {
      order.push('create');

      return spies.requestCreate(...args);
    },
    deleteMany: spies.requestDeleteMany,
    findMany: spies.requestFindMany,
    findUnique: spies.requestFindUnique,
    update: spies.requestUpdate,
    updateMany: spies.requestUpdateMany,
  },
  routineSwapRequestDismissal: {
    deleteMany: spies.dismissalDeleteMany,
    findMany: spies.dismissalFindMany,
    upsert: spies.dismissalUpsert,
  },
  routineTask: { findMany: spies.taskFindMany },
  routineTaskMark: { findUnique: spies.markFindUnique },
  routineTaskTurnOverride: {
    deleteMany: spies.overrideDeleteMany,
    findMany: spies.overrideFindMany,
    findUnique: spies.overrideFindUnique,
    upsert: spies.overrideUpsert,
  },
};

export async function setup(): Promise<RoutineSwapDatasource> {
  jest.resetAllMocks();
  order.length = 0;
  client.$transaction.mockImplementation(async (work: (tx: unknown) => Promise<unknown>) => {
    order.push('transaction');

    return work(client);
  });

  const module = await Test.createTestingModule({
    providers: [RoutineSwapDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  return module.get(RoutineSwapDatasource);
}
