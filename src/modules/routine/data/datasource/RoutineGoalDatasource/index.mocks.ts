import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { RoutineGoalDatasource } from './index';

export const spies = {
  dayFindMany: jest.fn(),
  dayFindUnique: jest.fn(),
  dayUpdate: jest.fn(),
  dayUpdateManyAndReturn: jest.fn(),
  dayUpsert: jest.fn(),
  entryCreate: jest.fn(),
  entryDelete: jest.fn(),
  entryFindFirst: jest.fn(),
  entryFindMany: jest.fn(),
  entryFindUnique: jest.fn(),
  taskCount: jest.fn(),
};

const client = {
  routineTask: { count: spies.taskCount },
  routineTaskGoalDay: {
    findMany: spies.dayFindMany,
    findUnique: spies.dayFindUnique,
    update: spies.dayUpdate,
    updateManyAndReturn: spies.dayUpdateManyAndReturn,
    upsert: spies.dayUpsert,
  },
  routineTaskGoalEntry: {
    create: spies.entryCreate,
    delete: spies.entryDelete,
    findFirst: spies.entryFindFirst,
    findMany: spies.entryFindMany,
    findUnique: spies.entryFindUnique,
  },
};

export async function setup(): Promise<RoutineGoalDatasource> {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [RoutineGoalDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  return module.get(RoutineGoalDatasource);
}
