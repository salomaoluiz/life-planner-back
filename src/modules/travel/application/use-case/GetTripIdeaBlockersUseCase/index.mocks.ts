import { Test } from '@nestjs/testing';

import { tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { GetTripIdeaBlockersUseCase } from './index';

export const spies = tripRepositorySpies();

export let setup: GetTripIdeaBlockersUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [GetTripIdeaBlockersUseCase, { provide: 'ITripRepository', useValue: spies }],
  }).compile();

  setup = module.get(GetTripIdeaBlockersUseCase);
});
