import { Test } from '@nestjs/testing';

import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';

import { DeleteRoutineUseCase } from './index';

export const spies = routineRepositorySpies();

export let setup: DeleteRoutineUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [DeleteRoutineUseCase, { provide: 'IRoutineRepository', useValue: spies }],
  }).compile();

  setup = module.get(DeleteRoutineUseCase);
});
