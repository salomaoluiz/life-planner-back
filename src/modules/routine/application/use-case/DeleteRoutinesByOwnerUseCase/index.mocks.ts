import { Test } from '@nestjs/testing';

import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';

import { DeleteRoutinesByOwnerUseCase } from './index';

export const spies = routineRepositorySpies();

export let setup: DeleteRoutinesByOwnerUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [DeleteRoutinesByOwnerUseCase, { provide: 'IRoutineRepository', useValue: spies }],
  }).compile();

  setup = module.get(DeleteRoutinesByOwnerUseCase);
});
