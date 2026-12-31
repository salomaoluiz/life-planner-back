import { Test } from '@nestjs/testing';

import {
  markFixture,
  routineMarkRepositorySpies,
} from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { MarkTx, RoutineMarkWrite } from '@routine/domain/repository';

import { SkipTaskMarksBatchUseCase } from './index';

export const spies = routineMarkRepositorySpies();
export const tx = {
  createMany: jest.fn(),
  expireOpenRequestsOn: jest.fn(),
  findMany: jest.fn(),
  findOverrides: jest.fn(),
  latest: jest.fn(),
};
// The order in which the lock and the transaction calls happen.
export const calls: string[] = [];

export let setup: SkipTaskMarksBatchUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  calls.length = 0;
  Object.assign(spies, routineMarkRepositorySpies());
  tx.findMany.mockResolvedValue([]);
  tx.findOverrides.mockResolvedValue([]);
  tx.expireOpenRequestsOn.mockImplementation(async () => {
    calls.push('expire');

    return 0;
  });
  tx.createMany.mockImplementation(async (writes: RoutineMarkWrite[]) => {
    calls.push('createMany');

    return writes.map((write) => markFixture({ ...write }));
  });
  spies.withTaskLock.mockImplementation(
    async (_taskId: string, work: (unit: MarkTx) => unknown) => {
      calls.push('lock');

      return work(tx as unknown as MarkTx);
    },
  );

  const module = await Test.createTestingModule({
    providers: [SkipTaskMarksBatchUseCase, { provide: 'IRoutineMarkRepository', useValue: spies }],
  }).compile();

  setup = module.get(SkipTaskMarksBatchUseCase);
});
