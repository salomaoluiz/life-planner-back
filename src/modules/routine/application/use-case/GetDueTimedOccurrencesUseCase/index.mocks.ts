import { Test } from '@nestjs/testing';

import { goalRepositorySpies } from '@routine/domain/entity/mocks/routineGoal.fixture';
import { routineNoticeRepositorySpies } from '@routine/domain/entity/mocks/routineNotice.fixture';
import { routineSwapRepositorySpies } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { routineMarkRepositorySpies } from '@routine/domain/entity/mocks/routineTaskMark.fixture';

import { GetDueTimedOccurrencesUseCase } from './index';

export const spies = routineMarkRepositorySpies();
export const swaps = routineSwapRepositorySpies();
export const notices = routineNoticeRepositorySpies();
export const goals = goalRepositorySpies();

export let setup: GetDueTimedOccurrencesUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineMarkRepositorySpies());
  Object.assign(swaps, routineSwapRepositorySpies());
  Object.assign(notices, routineNoticeRepositorySpies());
  Object.assign(goals, goalRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [
      GetDueTimedOccurrencesUseCase,
      { provide: 'IRoutineGoalRepository', useValue: goals },
      { provide: 'IRoutineMarkRepository', useValue: spies },
      { provide: 'IRoutineNoticeRepository', useValue: notices },
      { provide: 'IRoutineSwapRepository', useValue: swaps },
    ],
  }).compile();

  setup = module.get(GetDueTimedOccurrencesUseCase);
});
