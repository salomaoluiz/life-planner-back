import { Test } from '@nestjs/testing';

import { settlementRepositorySpies } from '@travel/domain/entity/mocks/settlement.fixture';
import {
  splitOwners,
  splitRepositorySpies,
  viewTargetFixture,
} from '@travel/domain/entity/mocks/split.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { GetTripSplitUseCase } from './index';

export const spies = tripRepositorySpies();
export const splitSpies = splitRepositorySpies();
export const settlementSpies = settlementRepositorySpies();
export const owners = splitOwners;
export { tripFixture, viewTargetFixture };

export let setup: GetTripSplitUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  spies.findById.mockResolvedValue(tripFixture());
  splitSpies.findSettings.mockResolvedValue(null);
  splitSpies.findGroups.mockResolvedValue([]);
  splitSpies.findShares.mockResolvedValue([]);
  splitSpies.listGuestExpenses.mockResolvedValue([]);
  splitSpies.writeShares.mockResolvedValue([]);
  settlementSpies.findAll.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      GetTripSplitUseCase,
      { provide: 'ITripRepository', useValue: spies },
      { provide: 'ITripSplitRepository', useValue: splitSpies },
      { provide: 'ITripSettlementRepository', useValue: settlementSpies },
    ],
  }).compile();

  setup = module.get(GetTripSplitUseCase);
});
