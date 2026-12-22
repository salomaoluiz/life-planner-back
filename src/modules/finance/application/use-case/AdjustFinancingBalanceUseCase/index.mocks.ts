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

import { AdjustFinancingBalanceUseCase } from './index';

let setup: AdjustFinancingBalanceUseCase;

beforeEach(async () => {
  resetRepositories();
  const module = await Test.createTestingModule({
    providers: [
      AdjustFinancingBalanceUseCase,
      { provide: 'IFinanceFinancingRepository', useValue: repositories.financing },
      { provide: FinancingStateService, useValue: repositories.state },
    ],
  }).compile();

  setup = module.get(AdjustFinancingBalanceUseCase);
});

export { account, category, owners, repositories, setup, stateOf, TODAY };
