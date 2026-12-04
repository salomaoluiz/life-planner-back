import { Test } from '@nestjs/testing';

import { tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { CreateTripUseCase } from './index';

export const spies = tripRepositorySpies();

export let setup: CreateTripUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [CreateTripUseCase, { provide: 'ITripRepository', useValue: spies }],
  }).compile();

  setup = module.get(CreateTripUseCase);
});
