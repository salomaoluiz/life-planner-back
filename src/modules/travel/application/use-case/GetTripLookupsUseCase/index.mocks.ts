import { Test } from '@nestjs/testing';

import { tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { GetTripLookupsUseCase } from './index';

export const spies = tripRepositorySpies();

export let setup: GetTripLookupsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [GetTripLookupsUseCase, { provide: 'ITripRepository', useValue: spies }],
  }).compile();

  setup = module.get(GetTripLookupsUseCase);
});
