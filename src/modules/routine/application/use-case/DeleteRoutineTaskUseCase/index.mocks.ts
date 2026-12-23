import { Test } from '@nestjs/testing';

import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';

import { DeleteRoutineTaskUseCase } from './index';

export const spies = routineRepositorySpies();

export let setup: DeleteRoutineTaskUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [DeleteRoutineTaskUseCase, { provide: 'IRoutineRepository', useValue: spies }],
  }).compile();

  setup = module.get(DeleteRoutineTaskUseCase);
});
