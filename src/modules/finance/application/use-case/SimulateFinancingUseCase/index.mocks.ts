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

import { SimulateFinancingUseCase } from './index';

let setup: SimulateFinancingUseCase;

beforeEach(async () => {
  resetRepositories();
  const module = await Test.createTestingModule({
    providers: [
      SimulateFinancingUseCase,
      { provide: 'IFinanceFinancingRepository', useValue: repositories.financing },
      { provide: FinancingStateService, useValue: repositories.state },
    ],
  }).compile();

  setup = module.get(SimulateFinancingUseCase);
});

export { account, category, owners, repositories, setup, stateOf, TODAY };
