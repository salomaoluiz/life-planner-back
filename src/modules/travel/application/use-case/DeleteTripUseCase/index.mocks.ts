import { Test } from '@nestjs/testing';

import { tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { DeleteTripUseCase } from './index';

export const spies = tripRepositorySpies();

export let setup: DeleteTripUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [DeleteTripUseCase, { provide: 'ITripRepository', useValue: spies }],
  }).compile();

  setup = module.get(DeleteTripUseCase);
});
