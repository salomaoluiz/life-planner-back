import { Test } from '@nestjs/testing';

import { repositorySpies } from '@investment/domain/entity/mocks/investment.fixture';
import {
  reviewRepositorySpies,
  reviewUnitSpies,
} from '@investment/domain/entity/mocks/review.fixture';

import { PostponeReviewUseCase } from './index';

export const spies = repositorySpies();
export const unit = reviewUnitSpies();
export const reviewSpies = reviewRepositorySpies(unit);

export let setup: PostponeReviewUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  reviewSpies.withLock.mockImplementation(async (_access, work) => work(unit));

  const module = await Test.createTestingModule({
    providers: [
      PostponeReviewUseCase,
      { provide: 'IInvestmentRepository', useValue: spies },
      { provide: 'IReviewRepository', useValue: reviewSpies },
    ],
  }).compile();

  setup = module.get(PostponeReviewUseCase);
});
