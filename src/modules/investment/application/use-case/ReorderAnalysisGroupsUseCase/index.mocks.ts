import { Test } from '@nestjs/testing';

import { analysisRepositorySpies } from '@investment/domain/entity/mocks/analysis.fixture';

import { ReorderAnalysisGroupsUseCase } from './index';

export const spies = analysisRepositorySpies();

export let setup: ReorderAnalysisGroupsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [ReorderAnalysisGroupsUseCase, { provide: 'IAnalysisRepository', useValue: spies }],
  }).compile();

  setup = module.get(ReorderAnalysisGroupsUseCase);
});
