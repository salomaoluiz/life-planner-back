import { Test } from '@nestjs/testing';

import { routineMarkRepositorySpies } from '@routine/domain/entity/mocks/routineTaskMark.fixture';

import { GetMaintenanceListUseCase } from './index';

export const spies = routineMarkRepositorySpies();

export let setup: GetMaintenanceListUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineMarkRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [GetMaintenanceListUseCase, { provide: 'IRoutineMarkRepository', useValue: spies }],
  }).compile();

  setup = module.get(GetMaintenanceListUseCase);
});
