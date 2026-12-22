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

import { ChangeFinancingTermUseCase } from './index';

let setup: ChangeFinancingTermUseCase;

beforeEach(async () => {
  resetRepositories();
  const module = await Test.createTestingModule({
    providers: [
      ChangeFinancingTermUseCase,
      { provide: 'IFinanceFinancingRepository', useValue: repositories.financing },
      { provide: FinancingStateService, useValue: repositories.state },
    ],
  }).compile();

  setup = module.get(ChangeFinancingTermUseCase);
});

export { account, category, owners, repositories, setup, stateOf, TODAY };
