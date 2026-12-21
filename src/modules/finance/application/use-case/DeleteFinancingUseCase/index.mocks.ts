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

import { DeleteFinancingUseCase } from './index';

let setup: DeleteFinancingUseCase;

beforeEach(async () => {
  resetRepositories();
  const module = await Test.createTestingModule({
    providers: [
      DeleteFinancingUseCase,
      { provide: 'IFinanceFinancingRepository', useValue: repositories.financing },
    ],
  }).compile();

  setup = module.get(DeleteFinancingUseCase);
});

export { account, category, owners, repositories, setup, stateOf, TODAY };
