import { Test } from '@nestjs/testing';

import { analysisRepositorySpies } from '@investment/domain/entity/mocks/analysis.fixture';

import { ImportMatrixTemplateUseCase } from './index';

export const spies = analysisRepositorySpies();

export let setup: ImportMatrixTemplateUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [ImportMatrixTemplateUseCase, { provide: 'IAnalysisRepository', useValue: spies }],
  }).compile();

  setup = module.get(ImportMatrixTemplateUseCase);
});
