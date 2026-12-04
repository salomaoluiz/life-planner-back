import { Test } from '@nestjs/testing';

import { AnalysisRepository } from './index';

export const spies = {
  countMatrixReviews: jest.fn(),
  createGroups: jest.fn(),
  deleteByOwner: jest.fn(),
  findAnswers: jest.fn(),
  findAssetGroups: jest.fn(),
  findGroupById: jest.fn(),
  findGroups: jest.fn(),
  findLatestAnswers: jest.fn(),
  findMatrixReviews: jest.fn(),
  replaceAssetGroups: jest.fn(),
  setOrder: jest.fn(),
  syncAssetDefaults: jest.fn(),
  updateGroup: jest.fn(),
};

export let setup: AnalysisRepository;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [AnalysisRepository, { provide: 'IAnalysisDatasource', useValue: spies }],
  }).compile();

  setup = module.get(AnalysisRepository);
});
