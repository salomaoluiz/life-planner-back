import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { RoutineCommentDatasource } from './index';

export const spies = {
  commentCount: jest.fn(),
  commentCreate: jest.fn(),
  commentDeleteMany: jest.fn(),
  commentFindMany: jest.fn(),
  commentFindUnique: jest.fn(),
  commentUpdate: jest.fn(),
  executeRaw: jest.fn(),
  mentionDeleteMany: jest.fn(),
  queryRaw: jest.fn(),
  readFindUnique: jest.fn(),
};

const client = {
  $executeRaw: spies.executeRaw,
  $queryRaw: spies.queryRaw,
  $transaction: jest.fn(),
  routineOccurrenceComment: {
    count: spies.commentCount,
    create: spies.commentCreate,
    deleteMany: spies.commentDeleteMany,
    findMany: spies.commentFindMany,
    findUnique: spies.commentFindUnique,
    update: spies.commentUpdate,
  },
  routineOccurrenceCommentMention: { deleteMany: spies.mentionDeleteMany },
  routineOccurrenceCommentRead: { findUnique: spies.readFindUnique },
};

export async function setup(): Promise<RoutineCommentDatasource> {
  jest.resetAllMocks();
  client.$transaction.mockImplementation(async (work: (tx: unknown) => Promise<unknown>) =>
    work(client),
  );

  const module = await Test.createTestingModule({
    providers: [RoutineCommentDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  return module.get(RoutineCommentDatasource);
}
