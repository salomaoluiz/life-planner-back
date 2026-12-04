import { Test } from '@nestjs/testing';

import { tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { GetTripByIdUseCase } from './index';

export const spies = tripRepositorySpies();

export let setup: GetTripByIdUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [GetTripByIdUseCase, { provide: 'ITripRepository', useValue: spies }],
  }).compile();

  setup = module.get(GetTripByIdUseCase);
});
