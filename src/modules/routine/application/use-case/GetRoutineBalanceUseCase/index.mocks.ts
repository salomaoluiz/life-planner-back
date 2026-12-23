import { Test } from '@nestjs/testing';

import { routineMarkRepositorySpies } from '@routine/domain/entity/mocks/routineTaskMark.fixture';

import { GetRoutineBalanceUseCase } from './index';

export const spies = routineMarkRepositorySpies();

export let setup: GetRoutineBalanceUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineMarkRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [GetRoutineBalanceUseCase, { provide: 'IRoutineMarkRepository', useValue: spies }],
  }).compile();

  setup = module.get(GetRoutineBalanceUseCase);
});
