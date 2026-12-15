import { Test } from '@nestjs/testing';

import { settlementRepositorySpies } from '@travel/domain/entity/mocks/settlement.fixture';
import { splitOwners } from '@travel/domain/entity/mocks/split.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { ReleaseTripSettlementRowsUseCase } from './index';

export const spies = tripRepositorySpies();
export const settlementSpies = settlementRepositorySpies();
export const owners = splitOwners;

export let setup: ReleaseTripSettlementRowsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  spies.findById.mockResolvedValue(tripFixture());

  const module = await Test.createTestingModule({
    providers: [
      ReleaseTripSettlementRowsUseCase,
      { provide: 'ITripRepository', useValue: spies },
      { provide: 'ITripSettlementRepository', useValue: settlementSpies },
    ],
  }).compile();

  setup = module.get(ReleaseTripSettlementRowsUseCase);
});
