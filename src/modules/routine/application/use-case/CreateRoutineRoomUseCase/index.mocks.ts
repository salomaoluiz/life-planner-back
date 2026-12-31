import { Test } from '@nestjs/testing';

import { routineRoomRepositorySpies } from '@routine/domain/entity/mocks/routineRoom.fixture';

import { CreateRoutineRoomUseCase } from './index';

export const spies = routineRoomRepositorySpies();

export let setup: CreateRoutineRoomUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRoomRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [CreateRoutineRoomUseCase, { provide: 'IRoutineRoomRepository', useValue: spies }],
  }).compile();

  setup = module.get(CreateRoutineRoomUseCase);
});
