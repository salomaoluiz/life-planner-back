import { Test } from '@nestjs/testing';

import { GetTripSplitUseCase } from '@travel/application/use-case/GetTripSplitUseCase';
import { settlementRepositorySpies } from '@travel/domain/entity/mocks/settlement.fixture';
import { splitOwners, splitRepositorySpies } from '@travel/domain/entity/mocks/split.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';
import { TripShareDefaultRule } from '@travel/domain/enum';

import { WaiveTripDebtUseCase } from './index';

export const spies = tripRepositorySpies();
export const splitSpies = splitRepositorySpies();
export const settlementSpies = settlementRepositorySpies();
export const getSplit = { execute: jest.fn() };
export const owners = splitOwners;

export let setup: WaiveTripDebtUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  spies.findById.mockResolvedValue(tripFixture());
  splitSpies.findSettings.mockResolvedValue({
    defaultRule: TripShareDefaultRule.EQUAL_ALL,
    enabled: true,
  });
  splitSpies.findGroups.mockResolvedValue([]);
  settlementSpies.create.mockImplementation(async (_tripId, input) => ({ ...input, id: 'new' }));

  const module = await Test.createTestingModule({
    providers: [
      WaiveTripDebtUseCase,
      { provide: 'ITripRepository', useValue: spies },
      { provide: 'ITripSplitRepository', useValue: splitSpies },
      { provide: 'ITripSettlementRepository', useValue: settlementSpies },
      { provide: GetTripSplitUseCase, useValue: getSplit },
    ],
  }).compile();

  setup = module.get(WaiveTripDebtUseCase);
});
