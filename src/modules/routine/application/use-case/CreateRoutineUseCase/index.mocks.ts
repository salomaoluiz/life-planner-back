import { Test } from '@nestjs/testing';

import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';

import { CreateRoutineUseCase } from './index';

export const spies = routineRepositorySpies();

export let setup: CreateRoutineUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [CreateRoutineUseCase, { provide: 'IRoutineRepository', useValue: spies }],
  }).compile();

  setup = module.get(CreateRoutineUseCase);
});
