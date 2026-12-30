import { Test } from '@nestjs/testing';

import {
  routineSwapRepositorySpies,
  swapTxSpies,
} from '@routine/domain/entity/mocks/routineSwap.fixture';
import { routineMarkRepositorySpies } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { SwapTx } from '@routine/domain/repository';

// The spies the swap use case tests share: both repositories, the task-lock unit and the ids each lock was taken on.
export const harness = {
  locks: [] as string[][],
  marks: routineMarkRepositorySpies(),
  swaps: routineSwapRepositorySpies(),
  tx: swapTxSpies(),
};

export async function compile<T>(useCase: new (...args: never[]) => T): Promise<T> {
  jest.resetAllMocks();
  harness.locks.length = 0;
  Object.assign(harness.marks, routineMarkRepositorySpies());
  Object.assign(harness.swaps, routineSwapRepositorySpies());
  Object.assign(harness.tx, swapTxSpies());
  harness.swaps.withTasksLock.mockImplementation(
    async (ids: string[], work: (unit: SwapTx) => unknown) => {
      harness.locks.push(ids);

      return work(harness.tx as unknown as SwapTx);
    },
  );

  const module = await Test.createTestingModule({
    providers: [
      useCase,
      { provide: 'IRoutineMarkRepository', useValue: harness.marks },
      { provide: 'IRoutineSwapRepository', useValue: harness.swaps },
    ],
  }).compile();

  return module.get(useCase);
}

// The 4xx/5xx body of a rejected use case: `code`, `details` and the HTTP status.
export async function failure(
  work: Promise<unknown>,
): Promise<{ code?: string; details?: unknown; status?: number }> {
  return work.then(
    () => ({}),
    (error: { getStatus?: () => number; response?: { code?: string; details?: unknown } }) => ({
      code: error.response?.code,
      details: error.response?.details,
      status: error.getStatus?.(),
    }),
  );
}
