import { Test } from '@nestjs/testing';

import { analysisRepositorySpies } from '@investment/domain/entity/mocks/analysis.fixture';

import { CreateAnalysisGroupUseCase } from './index';

export const spies = analysisRepositorySpies();

export let setup: CreateAnalysisGroupUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [CreateAnalysisGroupUseCase, { provide: 'IAnalysisRepository', useValue: spies }],
  }).compile();

  setup = module.get(CreateAnalysisGroupUseCase);
});
