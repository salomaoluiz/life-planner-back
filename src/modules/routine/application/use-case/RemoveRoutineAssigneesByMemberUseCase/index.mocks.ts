import { Test } from '@nestjs/testing';

import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';
import { routineSwapRepositorySpies } from '@routine/domain/entity/mocks/routineSwap.fixture';

import { RemoveRoutineAssigneesByMemberUseCase } from './index';

export const spies = routineRepositorySpies();
export const swaps = routineSwapRepositorySpies();

export let setup: RemoveRoutineAssigneesByMemberUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());
  Object.assign(swaps, routineSwapRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [
      RemoveRoutineAssigneesByMemberUseCase,
      { provide: 'IRoutineRepository', useValue: spies },
      { provide: 'IRoutineSwapRepository', useValue: swaps },
    ],
  }).compile();

  setup = module.get(RemoveRoutineAssigneesByMemberUseCase);
});
