import { Test } from '@nestjs/testing';

import { tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { DeleteTripsByOwnerUseCase } from './index';

export const spies = tripRepositorySpies();

export let setup: DeleteTripsByOwnerUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [DeleteTripsByOwnerUseCase, { provide: 'ITripRepository', useValue: spies }],
  }).compile();

  setup = module.get(DeleteTripsByOwnerUseCase);
});
