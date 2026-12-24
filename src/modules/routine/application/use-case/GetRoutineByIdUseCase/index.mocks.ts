import { Test } from '@nestjs/testing';

import { CountMarksUseCase } from '@routine/application/use-case/CountMarksUseCase';
import { GetTasksHistorySummaryUseCase } from '@routine/application/use-case/GetTasksHistorySummaryUseCase';
import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';

import { GetRoutineByIdUseCase } from './index';

export const spies = routineRepositorySpies();
export const countMarks = { execute: jest.fn() };
export const summary = { execute: jest.fn() };

export let setup: GetRoutineByIdUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());
  countMarks.execute.mockResolvedValue({ routine: 0, tasks: new Map() });
  summary.execute.mockResolvedValue(new Map());

  const module = await Test.createTestingModule({
    providers: [
      GetRoutineByIdUseCase,
      { provide: 'IRoutineRepository', useValue: spies },
      { provide: CountMarksUseCase, useValue: countMarks },
      { provide: GetTasksHistorySummaryUseCase, useValue: summary },
    ],
  }).compile();

  setup = module.get(GetRoutineByIdUseCase);
});
