import { Test } from '@nestjs/testing';

import { routineMarkRepositorySpies } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { MarkTx } from '@routine/domain/repository';

import { SetTaskMarkExpenseRowUseCase } from './index';

export const spies = routineMarkRepositorySpies();
export const tx = { setExpenseRow: jest.fn() };

export let setup: SetTaskMarkExpenseRowUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineMarkRepositorySpies());
  tx.setExpenseRow.mockResolvedValue(undefined);
  spies.withTaskLock.mockImplementation(async (_taskId: string, work: (unit: MarkTx) => unknown) =>
    work(tx as unknown as MarkTx),
  );

  const module = await Test.createTestingModule({
    providers: [
      SetTaskMarkExpenseRowUseCase,
      { provide: 'IRoutineMarkRepository', useValue: spies },
    ],
  }).compile();

  setup = module.get(SetTaskMarkExpenseRowUseCase);
});
