import { Test } from '@nestjs/testing';

import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';
import { routineNoticeRepositorySpies } from '@routine/domain/entity/mocks/routineNotice.fixture';
import { routineSwapRepositorySpies } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { routineMarkRepositorySpies } from '@routine/domain/entity/mocks/routineTaskMark.fixture';

import { GetRoutineUpcomingRemindersUseCase } from './index';

export const spies = routineMarkRepositorySpies();
export const swaps = routineSwapRepositorySpies();
export const notices = routineNoticeRepositorySpies();
export const routines = routineRepositorySpies();

export let setup: GetRoutineUpcomingRemindersUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineMarkRepositorySpies());
  Object.assign(swaps, routineSwapRepositorySpies());
  Object.assign(notices, routineNoticeRepositorySpies());
  Object.assign(routines, routineRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [
      GetRoutineUpcomingRemindersUseCase,
      { provide: 'IRoutineMarkRepository', useValue: spies },
      { provide: 'IRoutineNoticeRepository', useValue: notices },
      { provide: 'IRoutineRepository', useValue: routines },
      { provide: 'IRoutineSwapRepository', useValue: swaps },
    ],
  }).compile();

  setup = module.get(GetRoutineUpcomingRemindersUseCase);
});
