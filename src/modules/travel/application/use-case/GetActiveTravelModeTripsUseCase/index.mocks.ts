import { Test } from '@nestjs/testing';

import { tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { GetActiveTravelModeTripsUseCase } from './index';

export const spies = tripRepositorySpies();

export let setup: GetActiveTravelModeTripsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [GetActiveTravelModeTripsUseCase, { provide: 'ITripRepository', useValue: spies }],
  }).compile();

  setup = module.get(GetActiveTravelModeTripsUseCase);
});
