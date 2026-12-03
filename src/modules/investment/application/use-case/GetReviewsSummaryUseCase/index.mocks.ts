import { Test } from '@nestjs/testing';

import {
  reviewRepositorySpies,
  reviewUnitSpies,
} from '@investment/domain/entity/mocks/review.fixture';

import { GetReviewsSummaryUseCase } from './index';

export const reviewSpies = reviewRepositorySpies(reviewUnitSpies());

export let setup: GetReviewsSummaryUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [GetReviewsSummaryUseCase, { provide: 'IReviewRepository', useValue: reviewSpies }],
  }).compile();

  setup = module.get(GetReviewsSummaryUseCase);
});
