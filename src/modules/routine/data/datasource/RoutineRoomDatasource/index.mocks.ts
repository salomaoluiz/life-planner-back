import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { RoutineRoomDatasource } from './index';

export const order: string[] = [];
export const spies = {
  executeRaw: jest.fn(),
  listDeleteMany: jest.fn(),
  listFindUnique: jest.fn(),
  queryRaw: jest.fn(),
  roomCount: jest.fn(),
  roomCreate: jest.fn(),
  roomCreateMany: jest.fn(),
  roomDelete: jest.fn(),
  roomDeleteMany: jest.fn(),
  roomFindMany: jest.fn(),
  roomFindUnique: jest.fn(),
  roomUpdate: jest.fn(),
  taskCount: jest.fn(),
};

const client = {
  $executeRaw: (...args: unknown[]) => {
    order.push('executeRaw');

    return spies.executeRaw(...args);
  },
  $queryRaw: spies.queryRaw,
  $transaction: jest.fn(),
  routineRoom: {
    count: spies.roomCount,
    create: spies.roomCreate,
    createMany: (...args: unknown[]) => {
      order.push('createMany');

      return spies.roomCreateMany(...args);
    },
    delete: spies.roomDelete,
    deleteMany: spies.roomDeleteMany,
    findMany: spies.roomFindMany,
    findUnique: spies.roomFindUnique,
    update: spies.roomUpdate,
  },
  routineRoomList: { deleteMany: spies.listDeleteMany, findUnique: spies.listFindUnique },
  routineTask: { count: spies.taskCount },
};

export async function setup(): Promise<RoutineRoomDatasource> {
  jest.resetAllMocks();
  order.length = 0;
  client.$transaction.mockImplementation(async (work: (tx: unknown) => Promise<unknown>) =>
    work(client),
  );

  const module = await Test.createTestingModule({
    providers: [RoutineRoomDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  return module.get(RoutineRoomDatasource);
}
