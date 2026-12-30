import { Test } from '@nestjs/testing';

import { routineSwapRepositorySpies } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { routineMarkRepositorySpies } from '@routine/domain/entity/mocks/routineTaskMark.fixture';

import { GetMissedStreaksUseCase } from './index';

export const spies = routineMarkRepositorySpies();
export const swaps = routineSwapRepositorySpies();

export let setup: GetMissedStreaksUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineMarkRepositorySpies());
  Object.assign(swaps, routineSwapRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [
      GetMissedStreaksUseCase,
      { provide: 'IRoutineMarkRepository', useValue: spies },
      { provide: 'IRoutineSwapRepository', useValue: swaps },
    ],
  }).compile();

  setup = module.get(GetMissedStreaksUseCase);
});
