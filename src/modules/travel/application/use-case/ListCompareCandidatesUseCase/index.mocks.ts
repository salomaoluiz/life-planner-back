import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { ListCompareCandidatesUseCase } from './index';

export const spies = tripRepositorySpies();
export const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
export { tripFixture };

export let setup: ListCompareCandidatesUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [ListCompareCandidatesUseCase, { provide: 'ITripRepository', useValue: spies }],
  }).compile();

  setup = module.get(ListCompareCandidatesUseCase);
});
