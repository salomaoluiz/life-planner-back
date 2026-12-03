import { Test } from '@nestjs/testing';

import {
  quoteProviders,
  quoteSpies,
} from '@investment/application/service/QuoteContext/index.mocks';
import { allocationContext } from '@investment/domain/entity/mocks/allocation.fixture';
import { incomeRepositorySpies } from '@investment/domain/entity/mocks/income.fixture';
import { repositorySpies } from '@investment/domain/entity/mocks/investment.fixture';
import {
  reviewRepositorySpies,
  reviewUnitSpies,
} from '@investment/domain/entity/mocks/review.fixture';

import { GetReviewsUseCase } from './index';

export const spies = repositorySpies();
export const unit = reviewUnitSpies();
export const reviewSpies = reviewRepositorySpies(unit);
export const incomeSpies = incomeRepositorySpies();
export { quoteSpies };

export let setup: GetReviewsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  quoteSpies.load.mockResolvedValue(allocationContext(['ITSA4']));

  const module = await Test.createTestingModule({
    providers: [
      GetReviewsUseCase,
      { provide: 'IInvestmentRepository', useValue: spies },
      { provide: 'IReviewRepository', useValue: reviewSpies },
      { provide: 'IIncomeRepository', useValue: incomeSpies },
      ...quoteProviders,
    ],
  }).compile();

  setup = module.get(GetReviewsUseCase);
});
