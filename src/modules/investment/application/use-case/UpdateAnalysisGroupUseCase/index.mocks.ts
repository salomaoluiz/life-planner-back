import { Test } from '@nestjs/testing';

import { analysisRepositorySpies } from '@investment/domain/entity/mocks/analysis.fixture';

import { UpdateAnalysisGroupUseCase } from './index';

export const spies = analysisRepositorySpies();

export let setup: UpdateAnalysisGroupUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [UpdateAnalysisGroupUseCase, { provide: 'IAnalysisRepository', useValue: spies }],
  }).compile();

  setup = module.get(UpdateAnalysisGroupUseCase);
});
