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

import { CreateFinancingUseCase } from './index';

let setup: CreateFinancingUseCase;

beforeEach(async () => {
  resetRepositories();
  const module = await Test.createTestingModule({
    providers: [
      CreateFinancingUseCase,
      { provide: 'IFinanceAccountRepository', useValue: repositories.accounts },
      { provide: 'IFinanceCategoryRepository', useValue: repositories.categories },
      { provide: 'IFinanceFinancingRepository', useValue: repositories.financing },
      { provide: FinancingStateService, useValue: repositories.state },
    ],
  }).compile();

  setup = module.get(CreateFinancingUseCase);
});

export { account, category, owners, repositories, setup, stateOf, TODAY };
