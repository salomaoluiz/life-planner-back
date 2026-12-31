import { Test } from '@nestjs/testing';

import { routineMarkRepositorySpies } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { MarkTx } from '@routine/domain/repository';

import { DeleteTaskMarkUseCase } from './index';

export const spies = routineMarkRepositorySpies();
export const tx = {
  countDoneInRange: jest.fn(),
  delete: jest.fn(),
  expireOpenRequests: jest.fn(),
  find: jest.fn(),
  findOverride: jest.fn(),
  latest: jest.fn(),
  upsert: jest.fn(),
};

export let setup: DeleteTaskMarkUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineMarkRepositorySpies());
  spies.withTaskLock.mockImplementation(async (_taskId: string, work: (unit: MarkTx) => unknown) =>
    work(tx as unknown as MarkTx),
  );

  const module = await Test.createTestingModule({
    providers: [DeleteTaskMarkUseCase, { provide: 'IRoutineMarkRepository', useValue: spies }],
  }).compile();

  setup = module.get(DeleteTaskMarkUseCase);
});
