import { Test } from '@nestjs/testing';

import {
  quoteProviders,
  quoteSpies,
} from '@investment/application/service/QuoteContext/index.mocks';
import { allocationRepositorySpies } from '@investment/domain/entity/mocks/allocation.fixture';
import { repositorySpies } from '@investment/domain/entity/mocks/investment.fixture';

import { GetAllocationUseCase } from './index';

export const spies = repositorySpies();
export const allocationSpies = allocationRepositorySpies();
export { quoteSpies };

export let setup: GetAllocationUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      GetAllocationUseCase,
      { provide: 'IInvestmentRepository', useValue: spies },
      { provide: 'IAllocationRepository', useValue: allocationSpies },
      ...quoteProviders,
    ],
  }).compile();

  setup = module.get(GetAllocationUseCase);
});
