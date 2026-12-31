import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { RoutineTemplateDatasource } from './index';

export const spies = {
  queryRaw: jest.fn(),
  taskCreateMany: jest.fn(),
  taskDeleteMany: jest.fn(),
  templateCount: jest.fn(),
  templateCreate: jest.fn(),
  templateDelete: jest.fn(),
  templateDeleteMany: jest.fn(),
  templateFindUnique: jest.fn(),
  templateUpdate: jest.fn(),
};

const client = {
  $queryRaw: spies.queryRaw,
  $transaction: jest.fn(),
  routineTemplate: {
    count: spies.templateCount,
    create: spies.templateCreate,
    delete: spies.templateDelete,
    deleteMany: spies.templateDeleteMany,
    findUnique: spies.templateFindUnique,
    update: spies.templateUpdate,
  },
  routineTemplateTask: {
    createMany: spies.taskCreateMany,
    deleteMany: spies.taskDeleteMany,
  },
};

export async function setup(): Promise<RoutineTemplateDatasource> {
  jest.resetAllMocks();
  client.$transaction.mockImplementation(async (work: (tx: unknown) => Promise<unknown>) =>
    work(client),
  );

  const module = await Test.createTestingModule({
    providers: [RoutineTemplateDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  return module.get(RoutineTemplateDatasource);
}
