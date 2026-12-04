import { Test } from '@nestjs/testing';

import { analysisRepositorySpies } from '@investment/domain/entity/mocks/analysis.fixture';

import { CopyAnalysisGroupsUseCase } from './index';

export const spies = analysisRepositorySpies();

export let setup: CopyAnalysisGroupsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [CopyAnalysisGroupsUseCase, { provide: 'IAnalysisRepository', useValue: spies }],
  }).compile();

  setup = module.get(CopyAnalysisGroupsUseCase);
});
