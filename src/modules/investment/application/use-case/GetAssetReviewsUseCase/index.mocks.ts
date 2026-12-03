import { Test } from '@nestjs/testing';

import { repositorySpies } from '@investment/domain/entity/mocks/investment.fixture';
import {
  reviewRepositorySpies,
  reviewUnitSpies,
} from '@investment/domain/entity/mocks/review.fixture';

import { GetAssetReviewsUseCase } from './index';

export const spies = repositorySpies();
export const unit = reviewUnitSpies();
export const reviewSpies = reviewRepositorySpies(unit);

export let setup: GetAssetReviewsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  reviewSpies.withLock.mockImplementation(async (_access, work) => work(unit));

  const module = await Test.createTestingModule({
    providers: [
      GetAssetReviewsUseCase,
      { provide: 'IInvestmentRepository', useValue: spies },
      { provide: 'IReviewRepository', useValue: reviewSpies },
    ],
  }).compile();

  setup = module.get(GetAssetReviewsUseCase);
});
