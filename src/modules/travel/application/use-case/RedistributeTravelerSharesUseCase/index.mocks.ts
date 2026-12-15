import { Test } from '@nestjs/testing';

import {
  splitOwners,
  splitRepositorySpies,
  viewTargetFixture,
} from '@travel/domain/entity/mocks/split.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { RedistributeTravelerSharesUseCase } from './index';

export const spies = tripRepositorySpies();
export const splitSpies = splitRepositorySpies();
export const owners = splitOwners;
export { tripFixture, viewTargetFixture };

export let setup: RedistributeTravelerSharesUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  spies.findById.mockResolvedValue(tripFixture());
  splitSpies.findSettings.mockResolvedValue(null);
  splitSpies.findGroups.mockResolvedValue([]);
  splitSpies.findShares.mockResolvedValue([]);
  splitSpies.listGuestExpenses.mockResolvedValue([]);
  splitSpies.writeShares.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      RedistributeTravelerSharesUseCase,
      { provide: 'ITripRepository', useValue: spies },
      { provide: 'ITripSplitRepository', useValue: splitSpies },
    ],
  }).compile();

  setup = module.get(RedistributeTravelerSharesUseCase);
});
