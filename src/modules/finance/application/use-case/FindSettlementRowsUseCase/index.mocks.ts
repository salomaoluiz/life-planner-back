import { Test } from '@nestjs/testing';

import {
  settlementOwners,
  settlementRowSpies,
} from '@finance/domain/entity/mocks/settlementRow.fixture';

import { FindSettlementRowsUseCase } from './index';

export const spies = settlementRowSpies();
export const owners = settlementOwners;

export let setup: FindSettlementRowsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      FindSettlementRowsUseCase,
      { provide: 'IFinanceSettlementRepository', useValue: spies },
    ],
  }).compile();

  setup = module.get(FindSettlementRowsUseCase);
});
