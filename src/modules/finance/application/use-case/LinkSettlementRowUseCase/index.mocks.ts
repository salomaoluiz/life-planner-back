import { Test } from '@nestjs/testing';

import {
  settlementOwners,
  settlementRowSpies,
} from '@finance/domain/entity/mocks/settlementRow.fixture';

import { LinkSettlementRowUseCase } from './index';

export const spies = settlementRowSpies();
export const owners = settlementOwners;

export let setup: LinkSettlementRowUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      LinkSettlementRowUseCase,
      { provide: 'IFinanceSettlementRepository', useValue: spies },
    ],
  }).compile();

  setup = module.get(LinkSettlementRowUseCase);
});
