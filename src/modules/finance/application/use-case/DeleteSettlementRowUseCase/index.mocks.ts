import { Test } from '@nestjs/testing';

import {
  settlementOwners,
  settlementRowSpies,
} from '@finance/domain/entity/mocks/settlementRow.fixture';

import { DeleteSettlementRowUseCase } from './index';

export const spies = settlementRowSpies();
export const owners = settlementOwners;

export let setup: DeleteSettlementRowUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      DeleteSettlementRowUseCase,
      { provide: 'IFinanceSettlementRepository', useValue: spies },
    ],
  }).compile();

  setup = module.get(DeleteSettlementRowUseCase);
});
