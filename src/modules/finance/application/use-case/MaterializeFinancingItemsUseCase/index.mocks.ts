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
import { EnvService } from '@shared/infra/env/env.service';

import { MaterializeFinancingItemsUseCase } from './index';

const envMock = { financeMaterializationGateTtlMs: 60000 };
let setup: MaterializeFinancingItemsUseCase;

beforeEach(async () => {
  resetRepositories();
  const module = await Test.createTestingModule({
    providers: [
      MaterializeFinancingItemsUseCase,
      { provide: 'IFinanceFinancingRepository', useValue: repositories.financing },
      { provide: FinancingStateService, useValue: repositories.state },
      { provide: EnvService, useValue: envMock },
    ],
  }).compile();

  setup = module.get(MaterializeFinancingItemsUseCase);
});

export { account, category, envMock, owners, repositories, setup, stateOf, TODAY };
