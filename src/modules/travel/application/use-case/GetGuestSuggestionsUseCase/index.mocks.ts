import { Test } from '@nestjs/testing';

import { tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { GetGuestSuggestionsUseCase } from './index';

export const spies = tripRepositorySpies();

export let setup: GetGuestSuggestionsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [GetGuestSuggestionsUseCase, { provide: 'ITripRepository', useValue: spies }],
  }).compile();

  setup = module.get(GetGuestSuggestionsUseCase);
});
