import { Test } from '@nestjs/testing';

import { routineMarkRepositorySpies } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { MarkTx } from '@routine/domain/repository';

import { GetTaskExpenseContextUseCase } from './index';

export const spies = routineMarkRepositorySpies();
export const tx = { findMany: jest.fn(), latest: jest.fn() };

export let setup: GetTaskExpenseContextUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineMarkRepositorySpies());
  tx.findMany.mockResolvedValue([]);
  tx.latest.mockResolvedValue(null);
  spies.withTaskLock.mockImplementation(async (_taskId: string, work: (unit: MarkTx) => unknown) =>
    work(tx as unknown as MarkTx),
  );

  const module = await Test.createTestingModule({
    providers: [
      GetTaskExpenseContextUseCase,
      { provide: 'IRoutineMarkRepository', useValue: spies },
    ],
  }).compile();

  setup = module.get(GetTaskExpenseContextUseCase);
});
