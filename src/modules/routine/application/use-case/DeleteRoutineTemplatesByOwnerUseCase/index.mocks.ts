import { Test } from '@nestjs/testing';

import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';
import { routineTemplateRepositorySpies } from '@routine/domain/entity/mocks/routineTemplate.fixture';

import { DeleteRoutineTemplatesByOwnerUseCase } from './index';

export const spies = routineRepositorySpies();
export const templateSpies = routineTemplateRepositorySpies();

export let setup: DeleteRoutineTemplatesByOwnerUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());
  Object.assign(templateSpies, routineTemplateRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [
      DeleteRoutineTemplatesByOwnerUseCase,
      { provide: 'IRoutineRepository', useValue: spies },
      { provide: 'IRoutineTemplateRepository', useValue: templateSpies },
    ],
  }).compile();

  setup = module.get(DeleteRoutineTemplatesByOwnerUseCase);
});
