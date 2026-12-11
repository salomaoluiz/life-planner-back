import { Test } from '@nestjs/testing';

import { tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { SetHomeDismissalUseCase } from './index';

export const spies = tripRepositorySpies();

export let setup: SetHomeDismissalUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [SetHomeDismissalUseCase, { provide: 'ITripRepository', useValue: spies }],
  }).compile();

  setup = module.get(SetHomeDismissalUseCase);
});
