import { Test } from '@nestjs/testing';

import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';
import { routineRoomRepositorySpies } from '@routine/domain/entity/mocks/routineRoom.fixture';
import { routineSwapRepositorySpies } from '@routine/domain/entity/mocks/routineSwap.fixture';

import { UpdateRoutineUseCase } from './index';

export const spies = routineRepositorySpies();
export const swaps = routineSwapRepositorySpies();
export const roomSpies = routineRoomRepositorySpies();

export let setup: UpdateRoutineUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());
  Object.assign(swaps, routineSwapRepositorySpies());
  Object.assign(roomSpies, routineRoomRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [
      UpdateRoutineUseCase,
      { provide: 'IRoutineRepository', useValue: spies },
      { provide: 'IRoutineSwapRepository', useValue: swaps },
      { provide: 'IRoutineRoomRepository', useValue: roomSpies },
    ],
  }).compile();

  setup = module.get(UpdateRoutineUseCase);
});
