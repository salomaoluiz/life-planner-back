import { Test } from '@nestjs/testing';

import { routineRoomRepositorySpies } from '@routine/domain/entity/mocks/routineRoom.fixture';

import { DeleteRoutineRoomUseCase } from './index';

export const spies = routineRoomRepositorySpies();

export let setup: DeleteRoutineRoomUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRoomRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [DeleteRoutineRoomUseCase, { provide: 'IRoutineRoomRepository', useValue: spies }],
  }).compile();

  setup = module.get(DeleteRoutineRoomUseCase);
});
