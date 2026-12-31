import { Test } from '@nestjs/testing';

import { routineRoomRepositorySpies } from '@routine/domain/entity/mocks/routineRoom.fixture';

import { ReorderRoutineRoomsUseCase } from './index';

export const spies = routineRoomRepositorySpies();

export let setup: ReorderRoutineRoomsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRoomRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [ReorderRoutineRoomsUseCase, { provide: 'IRoutineRoomRepository', useValue: spies }],
  }).compile();

  setup = module.get(ReorderRoutineRoomsUseCase);
});
