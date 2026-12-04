import { Test } from '@nestjs/testing';

import { repositorySpies } from '@investment/domain/entity/mocks/investment.fixture';

import { DeleteInvestmentsByOwnerUseCase } from './index';

export const spies = repositorySpies();
export const allocationSpies = { deleteByOwner: jest.fn() };
export const reviewSpies = { deleteByOwner: jest.fn() };
export const analysisSpies = { deleteByOwner: jest.fn() };

export let setup: DeleteInvestmentsByOwnerUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      DeleteInvestmentsByOwnerUseCase,
      { provide: 'IInvestmentRepository', useValue: spies },
      { provide: 'IAllocationRepository', useValue: allocationSpies },
      { provide: 'IReviewRepository', useValue: reviewSpies },
      { provide: 'IAnalysisRepository', useValue: analysisSpies },
    ],
  }).compile();

  setup = module.get(DeleteInvestmentsByOwnerUseCase);
});
