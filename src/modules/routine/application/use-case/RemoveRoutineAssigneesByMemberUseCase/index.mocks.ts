import { Test } from '@nestjs/testing';

import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';

import { RemoveRoutineAssigneesByMemberUseCase } from './index';

export const spies = routineRepositorySpies();

export let setup: RemoveRoutineAssigneesByMemberUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [
      RemoveRoutineAssigneesByMemberUseCase,
      { provide: 'IRoutineRepository', useValue: spies },
    ],
  }).compile();

  setup = module.get(RemoveRoutineAssigneesByMemberUseCase);
});
