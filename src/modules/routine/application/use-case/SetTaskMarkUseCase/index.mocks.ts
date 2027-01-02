import { Test } from '@nestjs/testing';

import {
  markFixture,
  routineMarkRepositorySpies,
} from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { MarkTx, RoutineMarkWrite } from '@routine/domain/repository';

import { SetTaskMarkUseCase } from './index';

export const spies = routineMarkRepositorySpies();
export const tx = {
  countDoneInRange: jest.fn(),
  createComment: jest.fn(),
  delete: jest.fn(),
  expireOpenRequests: jest.fn(),
  find: jest.fn(),
  findOverride: jest.fn(),
  findPointsSettings: jest.fn(),
  latest: jest.fn(),
  markGoalReached: jest.fn(),
  previousTo: jest.fn(),
  sumFamilyPointsInMonth: jest.fn(),
  upsert: jest.fn(),
};
// The order in which the lock and the transaction calls happen.
export const calls: string[] = [];

export let setup: SetTaskMarkUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  calls.length = 0;
  Object.assign(spies, routineMarkRepositorySpies());
  tx.countDoneInRange.mockImplementation(async () => {
    calls.push('count');

    return 0;
  });
  tx.createComment.mockImplementation(async (write: { body: string }) => ({
    authorId: 'user-1',
    body: write.body,
    createdAt: new Date('2026-12-21T12:00:00.000Z'),
    dueDate: '2026-12-21',
    editedAt: null,
    id: 'comment-1',
    mentions: [],
    taskId: 'task-1',
  }));
  tx.findOverride.mockResolvedValue(null);
  tx.findPointsSettings.mockResolvedValue(null);
  tx.markGoalReached.mockResolvedValue(true);
  tx.sumFamilyPointsInMonth.mockResolvedValue(0);
  tx.expireOpenRequests.mockResolvedValue(0);
  tx.upsert.mockImplementation(async (write: RoutineMarkWrite) => {
    calls.push('upsert');

    return markFixture({ ...write });
  });
  spies.withTaskLock.mockImplementation(
    async (_taskId: string, work: (unit: MarkTx) => unknown) => {
      calls.push('lock');

      return work(tx as unknown as MarkTx);
    },
  );

  const module = await Test.createTestingModule({
    providers: [SetTaskMarkUseCase, { provide: 'IRoutineMarkRepository', useValue: spies }],
  }).compile();

  setup = module.get(SetTaskMarkUseCase);
});
