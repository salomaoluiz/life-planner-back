import { Test } from '@nestjs/testing';

import { analysisRepositorySpies } from '@investment/domain/entity/mocks/analysis.fixture';
import { repositorySpies } from '@investment/domain/entity/mocks/investment.fixture';

import { SetAssetAnalysisGroupsUseCase } from './index';

export const spies = analysisRepositorySpies();
export const investmentSpies = repositorySpies();

export let setup: SetAssetAnalysisGroupsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      SetAssetAnalysisGroupsUseCase,
      { provide: 'IAnalysisRepository', useValue: spies },
      { provide: 'IInvestmentRepository', useValue: investmentSpies },
    ],
  }).compile();

  setup = module.get(SetAssetAnalysisGroupsUseCase);
});
