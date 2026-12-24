import { Test } from '@nestjs/testing';

import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';
import { routineTemplateRepositorySpies } from '@routine/domain/entity/mocks/routineTemplate.fixture';

import { ListRoutineTemplatesUseCase } from './index';

export const spies = routineRepositorySpies();
export const templateSpies = routineTemplateRepositorySpies();

export let setup: ListRoutineTemplatesUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());
  Object.assign(templateSpies, routineTemplateRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [
      ListRoutineTemplatesUseCase,
      { provide: 'IRoutineRepository', useValue: spies },
      { provide: 'IRoutineTemplateRepository', useValue: templateSpies },
    ],
  }).compile();

  setup = module.get(ListRoutineTemplatesUseCase);
});
