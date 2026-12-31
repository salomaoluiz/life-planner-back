import { Test } from '@nestjs/testing';

import {
  routineRepositorySpies,
  routineStockRepositorySpies,
} from '@routine/domain/entity/mocks/routine.fixture';
import { routineRoomRepositorySpies } from '@routine/domain/entity/mocks/routineRoom.fixture';

import { CreateRoutineTaskUseCase } from './index';

export const spies = routineRepositorySpies();

export const roomSpies = routineRoomRepositorySpies();

export const stockSpies = routineStockRepositorySpies();

export let setup: CreateRoutineTaskUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());
  Object.assign(roomSpies, routineRoomRepositorySpies());
  Object.assign(stockSpies, routineStockRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [
      CreateRoutineTaskUseCase,
      { provide: 'IRoutineRepository', useValue: spies },
      { provide: 'IRoutineRoomRepository', useValue: roomSpies },
      { provide: 'IRoutineStockRepository', useValue: stockSpies },
    ],
  }).compile();

  setup = module.get(CreateRoutineTaskUseCase);
});
