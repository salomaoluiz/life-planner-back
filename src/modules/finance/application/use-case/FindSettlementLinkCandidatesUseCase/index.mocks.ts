import { Test } from '@nestjs/testing';

import {
  settlementOwners,
  settlementRowSpies,
} from '@finance/domain/entity/mocks/settlementRow.fixture';

import { FindSettlementLinkCandidatesUseCase } from './index';

export const spies = settlementRowSpies();
export const owners = settlementOwners;

export let setup: FindSettlementLinkCandidatesUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      FindSettlementLinkCandidatesUseCase,
      { provide: 'IFinanceSettlementRepository', useValue: spies },
    ],
  }).compile();

  setup = module.get(FindSettlementLinkCandidatesUseCase);
});
