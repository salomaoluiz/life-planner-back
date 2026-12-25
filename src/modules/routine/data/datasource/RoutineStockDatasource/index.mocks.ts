import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { RoutineStockDatasource } from './index';

export const order: string[] = [];
export const spies = {
  linkCreateMany: jest.fn(),
  linkDeleteMany: jest.fn(),
  linkFindMany: jest.fn(),
  linkGroupBy: jest.fn(),
  linkUpdateMany: jest.fn(),
  markFindMany: jest.fn(),
  taskFindMany: jest.fn(),
};

const client = {
  routineTask: { findMany: spies.taskFindMany },
  routineTaskMark: { findMany: spies.markFindMany },
  routineTaskStockItem: {
    createMany: (...args: unknown[]) => {
      order.push('createMany');

      return spies.linkCreateMany(...args);
    },
    deleteMany: (...args: unknown[]) => {
      order.push('deleteMany');

      return spies.linkDeleteMany(...args);
    },
    findMany: spies.linkFindMany,
    groupBy: spies.linkGroupBy,
    updateMany: spies.linkUpdateMany,
  },
};

export async function setup(): Promise<RoutineStockDatasource> {
  jest.resetAllMocks();
  order.length = 0;

  const module = await Test.createTestingModule({
    providers: [RoutineStockDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  return module.get(RoutineStockDatasource);
}
