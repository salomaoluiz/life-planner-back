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

import { PreviewFinancingUseCase } from './index';

let setup: PreviewFinancingUseCase;

beforeEach(async () => {
  resetRepositories();
  const module = await Test.createTestingModule({
    providers: [PreviewFinancingUseCase],
  }).compile();

  setup = module.get(PreviewFinancingUseCase);
});

export { account, category, owners, repositories, setup, stateOf, TODAY };
