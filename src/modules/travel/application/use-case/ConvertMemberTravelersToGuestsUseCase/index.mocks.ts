import { Test } from '@nestjs/testing';

import { tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { ConvertMemberTravelersToGuestsUseCase } from './index';

export const spies = tripRepositorySpies();

export let setup: ConvertMemberTravelersToGuestsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      ConvertMemberTravelersToGuestsUseCase,
      { provide: 'ITripRepository', useValue: spies },
    ],
  }).compile();

  setup = module.get(ConvertMemberTravelersToGuestsUseCase);
});
