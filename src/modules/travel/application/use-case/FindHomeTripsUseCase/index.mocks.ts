import { Test } from '@nestjs/testing';

import { tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { FindHomeTripsUseCase } from './index';

export const spies = tripRepositorySpies();

export let setup: FindHomeTripsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [FindHomeTripsUseCase, { provide: 'ITripRepository', useValue: spies }],
  }).compile();

  setup = module.get(FindHomeTripsUseCase);
});
