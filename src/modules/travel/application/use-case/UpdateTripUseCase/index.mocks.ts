import { Test } from '@nestjs/testing';

import { tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { UpdateTripUseCase } from './index';

export const spies = tripRepositorySpies();

export let setup: UpdateTripUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [UpdateTripUseCase, { provide: 'ITripRepository', useValue: spies }],
  }).compile();

  setup = module.get(UpdateTripUseCase);
});
