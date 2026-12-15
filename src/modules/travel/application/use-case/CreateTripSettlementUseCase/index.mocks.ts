import { Test } from '@nestjs/testing';

import { settlementRepositorySpies } from '@travel/domain/entity/mocks/settlement.fixture';

import { CreateTripSettlementUseCase } from './index';

export const settlementSpies = settlementRepositorySpies();

export let setup: CreateTripSettlementUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      CreateTripSettlementUseCase,
      { provide: 'ITripSettlementRepository', useValue: settlementSpies },
    ],
  }).compile();

  setup = module.get(CreateTripSettlementUseCase);
});
