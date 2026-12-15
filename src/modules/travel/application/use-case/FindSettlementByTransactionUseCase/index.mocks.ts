import { Test } from '@nestjs/testing';

import { settlementRepositorySpies } from '@travel/domain/entity/mocks/settlement.fixture';

import { FindSettlementByTransactionUseCase } from './index';

export const settlementSpies = settlementRepositorySpies();

export let setup: FindSettlementByTransactionUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      FindSettlementByTransactionUseCase,
      { provide: 'ITripSettlementRepository', useValue: settlementSpies },
    ],
  }).compile();

  setup = module.get(FindSettlementByTransactionUseCase);
});
