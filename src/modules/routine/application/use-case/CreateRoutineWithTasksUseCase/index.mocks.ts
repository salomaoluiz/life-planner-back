import { Test } from '@nestjs/testing';

import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';

import { CreateRoutineWithTasksUseCase } from './index';

export const spies = routineRepositorySpies();

export let setup: CreateRoutineWithTasksUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [CreateRoutineWithTasksUseCase, { provide: 'IRoutineRepository', useValue: spies }],
  }).compile();

  setup = module.get(CreateRoutineWithTasksUseCase);
});
