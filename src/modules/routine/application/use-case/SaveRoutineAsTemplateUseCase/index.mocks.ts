import { Test } from '@nestjs/testing';

import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';
import { routineRoomRepositorySpies } from '@routine/domain/entity/mocks/routineRoom.fixture';
import { routineTemplateRepositorySpies } from '@routine/domain/entity/mocks/routineTemplate.fixture';

import { SaveRoutineAsTemplateUseCase } from './index';

export const spies = routineRepositorySpies();
export const roomSpies = routineRoomRepositorySpies();
export const templateSpies = routineTemplateRepositorySpies();

export let setup: SaveRoutineAsTemplateUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());
  Object.assign(roomSpies, routineRoomRepositorySpies());
  Object.assign(templateSpies, routineTemplateRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [
      SaveRoutineAsTemplateUseCase,
      { provide: 'IRoutineRepository', useValue: spies },
      { provide: 'IRoutineRoomRepository', useValue: roomSpies },
      { provide: 'IRoutineTemplateRepository', useValue: templateSpies },
    ],
  }).compile();

  setup = module.get(SaveRoutineAsTemplateUseCase);
});
