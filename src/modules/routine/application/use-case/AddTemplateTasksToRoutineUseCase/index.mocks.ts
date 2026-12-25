import { Test } from '@nestjs/testing';

import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';
import { routineRoomRepositorySpies } from '@routine/domain/entity/mocks/routineRoom.fixture';

import { AddTemplateTasksToRoutineUseCase } from './index';

export const spies = routineRepositorySpies();
export const roomSpies = routineRoomRepositorySpies();

export let setup: AddTemplateTasksToRoutineUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());
  Object.assign(roomSpies, routineRoomRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [
      AddTemplateTasksToRoutineUseCase,
      { provide: 'IRoutineRepository', useValue: spies },
      { provide: 'IRoutineRoomRepository', useValue: roomSpies },
    ],
  }).compile();

  setup = module.get(AddTemplateTasksToRoutineUseCase);
});
