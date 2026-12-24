import { Test } from '@nestjs/testing';

import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';

import { AddTemplateTasksToRoutineUseCase } from './index';

export const spies = routineRepositorySpies();

export let setup: AddTemplateTasksToRoutineUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [
      AddTemplateTasksToRoutineUseCase,
      { provide: 'IRoutineRepository', useValue: spies },
    ],
  }).compile();

  setup = module.get(AddTemplateTasksToRoutineUseCase);
});
