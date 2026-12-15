import { Test } from '@nestjs/testing';

import { splitOwners, splitRepositorySpies } from '@travel/domain/entity/mocks/split.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';
import { TripShareDefaultRule } from '@travel/domain/enum';

import { ResolveTripSettlementUseCase } from './index';

export const spies = tripRepositorySpies();
export const splitSpies = splitRepositorySpies();
export const owners = splitOwners;
export { tripFixture };

export let setup: ResolveTripSettlementUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  spies.findById.mockResolvedValue(tripFixture());
  splitSpies.findSettings.mockResolvedValue({
    defaultRule: TripShareDefaultRule.EQUAL_ALL,
    enabled: true,
  });
  splitSpies.findGroups.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      ResolveTripSettlementUseCase,
      { provide: 'ITripRepository', useValue: spies },
      { provide: 'ITripSplitRepository', useValue: splitSpies },
    ],
  }).compile();

  setup = module.get(ResolveTripSettlementUseCase);
});
