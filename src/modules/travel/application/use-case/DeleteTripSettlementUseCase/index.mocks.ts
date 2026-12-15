import { Test } from '@nestjs/testing';

import { settlementRepositorySpies } from '@travel/domain/entity/mocks/settlement.fixture';

import { DeleteTripSettlementUseCase } from './index';

export const settlementSpies = settlementRepositorySpies();

export let setup: DeleteTripSettlementUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      DeleteTripSettlementUseCase,
      { provide: 'ITripSettlementRepository', useValue: settlementSpies },
    ],
  }).compile();

  setup = module.get(DeleteTripSettlementUseCase);
});
