import { Test } from '@nestjs/testing';

import {
  settlementOwners,
  settlementRowSpies,
} from '@finance/domain/entity/mocks/settlementRow.fixture';

import { CreateSettlementRowUseCase } from './index';

export const spies = settlementRowSpies();
export const owners = settlementOwners;

export let setup: CreateSettlementRowUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      CreateSettlementRowUseCase,
      { provide: 'IFinanceSettlementRepository', useValue: spies },
    ],
  }).compile();

  setup = module.get(CreateSettlementRowUseCase);
});
