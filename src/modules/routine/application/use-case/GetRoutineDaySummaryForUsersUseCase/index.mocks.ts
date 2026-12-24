import { Test } from '@nestjs/testing';

import { routineNoticeRepositorySpies } from '@routine/domain/entity/mocks/routineNotice.fixture';
import { routineSwapRepositorySpies } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { routineMarkRepositorySpies } from '@routine/domain/entity/mocks/routineTaskMark.fixture';

import { GetRoutineDaySummaryForUsersUseCase } from './index';

export const spies = routineMarkRepositorySpies();
export const swaps = routineSwapRepositorySpies();
export const notices = routineNoticeRepositorySpies();

export let setup: GetRoutineDaySummaryForUsersUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineMarkRepositorySpies());
  Object.assign(swaps, routineSwapRepositorySpies());
  Object.assign(notices, routineNoticeRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [
      GetRoutineDaySummaryForUsersUseCase,
      { provide: 'IRoutineMarkRepository', useValue: spies },
      { provide: 'IRoutineNoticeRepository', useValue: notices },
      { provide: 'IRoutineSwapRepository', useValue: swaps },
    ],
  }).compile();

  setup = module.get(GetRoutineDaySummaryForUsersUseCase);
});
