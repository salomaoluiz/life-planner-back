import { Test } from '@nestjs/testing';

import { routineMarkRepositorySpies } from '@routine/domain/entity/mocks/routineTaskMark.fixture';

import { CountMarksUseCase } from './index';

export const spies = routineMarkRepositorySpies();

export let setup: CountMarksUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineMarkRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [CountMarksUseCase, { provide: 'IRoutineMarkRepository', useValue: spies }],
  }).compile();

  setup = module.get(CountMarksUseCase);
});
