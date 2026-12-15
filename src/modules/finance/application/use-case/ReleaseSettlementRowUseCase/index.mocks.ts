import { Test } from '@nestjs/testing';

import {
  settlementOwners,
  settlementRowSpies,
} from '@finance/domain/entity/mocks/settlementRow.fixture';

import { ReleaseSettlementRowUseCase } from './index';

export const spies = settlementRowSpies();
export const owners = settlementOwners;

export let setup: ReleaseSettlementRowUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      ReleaseSettlementRowUseCase,
      { provide: 'IFinanceSettlementRepository', useValue: spies },
    ],
  }).compile();

  setup = module.get(ReleaseSettlementRowUseCase);
});
