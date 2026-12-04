import { Test } from '@nestjs/testing';

import { analysisRepositorySpies } from '@investment/domain/entity/mocks/analysis.fixture';

import { GetAnalysisGroupsUseCase } from './index';

export const spies = analysisRepositorySpies();

export let setup: GetAnalysisGroupsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [GetAnalysisGroupsUseCase, { provide: 'IAnalysisRepository', useValue: spies }],
  }).compile();

  setup = module.get(GetAnalysisGroupsUseCase);
});
