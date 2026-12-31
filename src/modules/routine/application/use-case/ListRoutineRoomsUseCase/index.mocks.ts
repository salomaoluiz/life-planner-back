import { Test } from '@nestjs/testing';

import { routineRoomRepositorySpies } from '@routine/domain/entity/mocks/routineRoom.fixture';

import { ListRoutineRoomsUseCase } from './index';

export const spies = routineRoomRepositorySpies();

export let setup: ListRoutineRoomsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRoomRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [ListRoutineRoomsUseCase, { provide: 'IRoutineRoomRepository', useValue: spies }],
  }).compile();

  setup = module.get(ListRoutineRoomsUseCase);
});
