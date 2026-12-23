import { Test } from '@nestjs/testing';

import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';

import { UpdateRoutineUseCase } from './index';

export const spies = routineRepositorySpies();

export let setup: UpdateRoutineUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [UpdateRoutineUseCase, { provide: 'IRoutineRepository', useValue: spies }],
  }).compile();

  setup = module.get(UpdateRoutineUseCase);
});
