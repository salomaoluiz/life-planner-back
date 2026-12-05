import { Test } from '@nestjs/testing';

import { tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { SetTravelModeUseCase } from './index';

export const spies = tripRepositorySpies();

export let setup: SetTravelModeUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [SetTravelModeUseCase, { provide: 'ITripRepository', useValue: spies }],
  }).compile();

  setup = module.get(SetTravelModeUseCase);
});
