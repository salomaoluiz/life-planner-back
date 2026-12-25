import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { RoutineDatasource } from './index';

export const spies = {
  assigneeCreateMany: jest.fn(),
  assigneeDeleteMany: jest.fn(),
  queryRaw: jest.fn(),
  roomAggregate: jest.fn(),
  roomCreate: jest.fn(),
  roomCreateManyAndReturn: jest.fn(),
  rotationDeleteMany: jest.fn(),
  rotationMemberDeleteMany: jest.fn(),
  rotationUpdate: jest.fn(),
  rotationUpsert: jest.fn(),
  routineCount: jest.fn(),
  routineCreate: jest.fn(),
  routineDelete: jest.fn(),
  routineDeleteMany: jest.fn(),
  routineFindMany: jest.fn(),
  routineFindUnique: jest.fn(),
  routineUpdate: jest.fn(),
  taskCount: jest.fn(),
  taskCreate: jest.fn(),
  taskCreateManyAndReturn: jest.fn(),
  taskDelete: jest.fn(),
  taskFindMany: jest.fn(),
  taskFindUnique: jest.fn(),
  taskUpdate: jest.fn(),
  taskUpdateMany: jest.fn(),
};

const client = {
  $queryRaw: spies.queryRaw,
  $transaction: jest.fn(),
  routine: {
    count: spies.routineCount,
    create: spies.routineCreate,
    delete: spies.routineDelete,
    deleteMany: spies.routineDeleteMany,
    findMany: spies.routineFindMany,
    findUnique: spies.routineFindUnique,
    update: spies.routineUpdate,
  },
  routineRoom: {
    aggregate: spies.roomAggregate,
    create: spies.roomCreate,
    createManyAndReturn: spies.roomCreateManyAndReturn,
  },
  routineTask: {
    count: spies.taskCount,
    create: spies.taskCreate,
    createManyAndReturn: spies.taskCreateManyAndReturn,
    delete: spies.taskDelete,
    findMany: spies.taskFindMany,
    findUnique: spies.taskFindUnique,
    update: spies.taskUpdate,
    updateMany: spies.taskUpdateMany,
  },
  routineTaskAssignee: {
    createMany: spies.assigneeCreateMany,
    deleteMany: spies.assigneeDeleteMany,
  },
  routineTaskRotation: {
    deleteMany: spies.rotationDeleteMany,
    update: spies.rotationUpdate,
    upsert: spies.rotationUpsert,
  },
  routineTaskRotationMember: { deleteMany: spies.rotationMemberDeleteMany },
};

export async function setup(): Promise<RoutineDatasource> {
  jest.resetAllMocks();
  client.$transaction.mockImplementation(async (work: (tx: unknown) => Promise<unknown>) =>
    work(client),
  );

  const module = await Test.createTestingModule({
    providers: [RoutineDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  return module.get(RoutineDatasource);
}
