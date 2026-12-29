import { Test } from '@nestjs/testing';

import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';

import { CreateRoutineTaskUseCase } from './index';

export const spies = routineRepositorySpies();

export let setup: CreateRoutineTaskUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [CreateRoutineTaskUseCase, { provide: 'IRoutineRepository', useValue: spies }],
  }).compile();

  setup = module.get(CreateRoutineTaskUseCase);
});
