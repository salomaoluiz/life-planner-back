import { Test } from '@nestjs/testing';

import { routineMarkRepositorySpies } from '@routine/domain/entity/mocks/routineTaskMark.fixture';

import { GetTasksHistorySummaryUseCase } from './index';

export const spies = routineMarkRepositorySpies();

export let setup: GetTasksHistorySummaryUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineMarkRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [
      GetTasksHistorySummaryUseCase,
      { provide: 'IRoutineMarkRepository', useValue: spies },
    ],
  }).compile();

  setup = module.get(GetTasksHistorySummaryUseCase);
});
