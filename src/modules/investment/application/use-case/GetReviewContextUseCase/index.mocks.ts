import { Test } from '@nestjs/testing';

import {
  quoteProviders,
  quoteSpies,
} from '@investment/application/service/QuoteContext/index.mocks';
import { allocationRepositorySpies } from '@investment/domain/entity/mocks/allocation.fixture';
import { incomeRepositorySpies } from '@investment/domain/entity/mocks/income.fixture';
import {
  quoteRepositorySpies,
  repositorySpies,
} from '@investment/domain/entity/mocks/investment.fixture';

import { GetReviewContextUseCase } from './index';

export const spies = repositorySpies();
export const allocationSpies = allocationRepositorySpies();
export const incomeSpies = incomeRepositorySpies();
export const historySpies = quoteRepositorySpies();
export { quoteSpies };

export let setup: GetReviewContextUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      GetReviewContextUseCase,
      { provide: 'IInvestmentRepository', useValue: spies },
      { provide: 'IAllocationRepository', useValue: allocationSpies },
      { provide: 'IIncomeRepository', useValue: incomeSpies },
      // The QuoteContext mocks also provide 'IQuoteRepository' (only for the loader); the history reads use this one.
      ...quoteProviders.filter((provider) => provider.provide !== 'IQuoteRepository'),
      { provide: 'IQuoteRepository', useValue: historySpies },
    ],
  }).compile();

  setup = module.get(GetReviewContextUseCase);
});
