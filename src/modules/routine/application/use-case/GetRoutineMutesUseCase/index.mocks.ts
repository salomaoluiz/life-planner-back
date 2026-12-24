import { Test } from '@nestjs/testing';

import { routineNoticeRepositorySpies } from '@routine/domain/entity/mocks/routineNotice.fixture';

import { GetRoutineMutesUseCase } from './index';

export const spies = routineNoticeRepositorySpies();

export let setup: GetRoutineMutesUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineNoticeRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [GetRoutineMutesUseCase, { provide: 'IRoutineNoticeRepository', useValue: spies }],
  }).compile();

  setup = module.get(GetRoutineMutesUseCase);
});
