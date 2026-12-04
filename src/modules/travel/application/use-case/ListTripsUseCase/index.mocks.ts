import { Test } from '@nestjs/testing';

import { tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { ListTripsUseCase } from './index';

export const spies = tripRepositorySpies();

export let setup: ListTripsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [ListTripsUseCase, { provide: 'ITripRepository', useValue: spies }],
  }).compile();

  setup = module.get(ListTripsUseCase);
});
