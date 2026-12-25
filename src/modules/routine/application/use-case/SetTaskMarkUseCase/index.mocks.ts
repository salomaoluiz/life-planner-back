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
  delete: jest.fn(),
  expireOpenRequests: jest.fn(),
  find: jest.fn(),
  findOverride: jest.fn(),
  latest: jest.fn(),
  previousTo: jest.fn(),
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
  tx.findOverride.mockResolvedValue(null);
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
