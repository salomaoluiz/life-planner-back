import { Test } from '@nestjs/testing';

import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';
import { routineNoticeRepositorySpies } from '@routine/domain/entity/mocks/routineNotice.fixture';

import { SetRoutineMuteUseCase } from './index';

export const notices = routineNoticeRepositorySpies();
export const routines = routineRepositorySpies();

export let setup: SetRoutineMuteUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(notices, routineNoticeRepositorySpies());
  Object.assign(routines, routineRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [
      SetRoutineMuteUseCase,
      { provide: 'IRoutineNoticeRepository', useValue: notices },
      { provide: 'IRoutineRepository', useValue: routines },
    ],
  }).compile();

  setup = module.get(SetRoutineMuteUseCase);
});
