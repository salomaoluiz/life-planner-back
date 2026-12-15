import { Test } from '@nestjs/testing';

import { settlementRepositorySpies } from '@travel/domain/entity/mocks/settlement.fixture';

import { UpdateTripSettlementUseCase } from './index';

export const settlementSpies = settlementRepositorySpies();

export let setup: UpdateTripSettlementUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      UpdateTripSettlementUseCase,
      { provide: 'ITripSettlementRepository', useValue: settlementSpies },
    ],
  }).compile();

  setup = module.get(UpdateTripSettlementUseCase);
});
