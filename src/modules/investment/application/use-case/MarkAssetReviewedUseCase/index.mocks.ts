import { Test } from '@nestjs/testing';

import {
  quoteProviders,
  quoteSpies,
} from '@investment/application/service/QuoteContext/index.mocks';
import { allocationContext } from '@investment/domain/entity/mocks/allocation.fixture';
import { analysisRepositorySpies } from '@investment/domain/entity/mocks/analysis.fixture';
import { repositorySpies } from '@investment/domain/entity/mocks/investment.fixture';
import {
  reviewRepositorySpies,
  reviewUnitSpies,
} from '@investment/domain/entity/mocks/review.fixture';

import { MarkAssetReviewedUseCase } from './index';

export const spies = repositorySpies();
export const unit = reviewUnitSpies();
export const analysisSpies = analysisRepositorySpies();
export const reviewSpies = reviewRepositorySpies(unit);
export { quoteSpies };

export let setup: MarkAssetReviewedUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  reviewSpies.withLock.mockImplementation(async (_access, work) => work(unit));
  quoteSpies.load.mockResolvedValue(allocationContext(['ITSA4']));
  analysisSpies.findAssetGroups.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      MarkAssetReviewedUseCase,
      { provide: 'IInvestmentRepository', useValue: spies },
      { provide: 'IReviewRepository', useValue: reviewSpies },
      { provide: 'IAnalysisRepository', useValue: analysisSpies },
      ...quoteProviders,
    ],
  }).compile();

  setup = module.get(MarkAssetReviewedUseCase);
});
