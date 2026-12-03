import { Test } from '@nestjs/testing';

import {
  reviewRepositorySpies,
  reviewUnitSpies,
} from '@investment/domain/entity/mocks/review.fixture';

import { SetReviewSettingsUseCase } from './index';

export const unit = reviewUnitSpies();
export const reviewSpies = reviewRepositorySpies(unit);

export let setup: SetReviewSettingsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  reviewSpies.withLock.mockImplementation(async (_access, work) => work(unit));

  const module = await Test.createTestingModule({
    providers: [SetReviewSettingsUseCase, { provide: 'IReviewRepository', useValue: reviewSpies }],
  }).compile();

  setup = module.get(SetReviewSettingsUseCase);
});
