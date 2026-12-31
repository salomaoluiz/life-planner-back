import { Test } from '@nestjs/testing';

import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';

import { AssertRoutineLinkableUseCase } from './index';

export const spies = routineRepositorySpies();

export let setup: AssertRoutineLinkableUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [AssertRoutineLinkableUseCase, { provide: 'IRoutineRepository', useValue: spies }],
  }).compile();

  setup = module.get(AssertRoutineLinkableUseCase);
});
