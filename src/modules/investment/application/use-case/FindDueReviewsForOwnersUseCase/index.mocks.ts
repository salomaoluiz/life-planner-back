import { Test } from '@nestjs/testing';

import {
  reviewRepositorySpies,
  reviewUnitSpies,
} from '@investment/domain/entity/mocks/review.fixture';

import { FindDueReviewsForOwnersUseCase } from './index';

export const reviewSpies = reviewRepositorySpies(reviewUnitSpies());

export let setup: FindDueReviewsForOwnersUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      FindDueReviewsForOwnersUseCase,
      { provide: 'IReviewRepository', useValue: reviewSpies },
    ],
  }).compile();

  setup = module.get(FindDueReviewsForOwnersUseCase);
});
