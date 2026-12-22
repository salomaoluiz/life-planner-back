import { Test } from '@nestjs/testing';

import {
  account,
  category,
  owners,
  repositories,
  resetRepositories,
  stateOf,
  TODAY,
} from '@finance/application/service/FinancingAccess/index.mocks';
import { FinancingStateService } from '@finance/application/service/FinancingState';
import { CreateTransactionUseCase } from '@finance/application/use-case/CreateTransactionUseCase';

import { AmortizeFinancingUseCase } from './index';

const createTransaction = { execute: jest.fn() };
let setup: AmortizeFinancingUseCase;

beforeEach(async () => {
  resetRepositories();
  createTransaction.execute.mockResolvedValue({
    overLimit: false,
    transaction: { id: 'transaction-9' },
  });
  const module = await Test.createTestingModule({
    providers: [
      AmortizeFinancingUseCase,
      { provide: 'IFinanceFinancingRepository', useValue: repositories.financing },
      { provide: FinancingStateService, useValue: repositories.state },
      { provide: CreateTransactionUseCase, useValue: createTransaction },
    ],
  }).compile();

  setup = module.get(AmortizeFinancingUseCase);
});

export { account, category, createTransaction, owners, repositories, setup, stateOf, TODAY };
