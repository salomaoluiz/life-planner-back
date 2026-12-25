import { Test } from '@nestjs/testing';

import {
  routineRepositorySpies,
  routineStockRepositorySpies,
} from '@routine/domain/entity/mocks/routine.fixture';
import { routineRoomRepositorySpies } from '@routine/domain/entity/mocks/routineRoom.fixture';
import { routineSwapRepositorySpies } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { routineMarkRepositorySpies } from '@routine/domain/entity/mocks/routineTaskMark.fixture';

import { UpdateRoutineTaskUseCase } from './index';

export const spies = routineRepositorySpies();
export const swaps = routineSwapRepositorySpies();
export const markSpies = routineMarkRepositorySpies();
export const roomSpies = routineRoomRepositorySpies();
export const stockSpies = routineStockRepositorySpies();

export let setup: UpdateRoutineTaskUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());
  Object.assign(swaps, routineSwapRepositorySpies());
  Object.assign(markSpies, routineMarkRepositorySpies());
  Object.assign(roomSpies, routineRoomRepositorySpies());
  Object.assign(stockSpies, routineStockRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [
      UpdateRoutineTaskUseCase,
      { provide: 'IRoutineRepository', useValue: spies },
      { provide: 'IRoutineSwapRepository', useValue: swaps },
      { provide: 'IRoutineMarkRepository', useValue: markSpies },
      { provide: 'IRoutineRoomRepository', useValue: roomSpies },
      { provide: 'IRoutineStockRepository', useValue: stockSpies },
    ],
  }).compile();

  setup = module.get(UpdateRoutineTaskUseCase);
});
