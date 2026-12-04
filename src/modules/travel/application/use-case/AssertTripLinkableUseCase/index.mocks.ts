import { Test } from '@nestjs/testing';

import { tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { AssertTripLinkableUseCase } from './index';

export const spies = tripRepositorySpies();

export let setup: AssertTripLinkableUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [AssertTripLinkableUseCase, { provide: 'ITripRepository', useValue: spies }],
  }).compile();

  setup = module.get(AssertTripLinkableUseCase);
});
