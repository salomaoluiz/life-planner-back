import { Test } from '@nestjs/testing';

import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';

import { GetRoutineLookupsUseCase } from './index';

export const spies = routineRepositorySpies();

export let setup: GetRoutineLookupsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [GetRoutineLookupsUseCase, { provide: 'IRoutineRepository', useValue: spies }],
  }).compile();

  setup = module.get(GetRoutineLookupsUseCase);
});
