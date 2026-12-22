import { Test } from '@nestjs/testing';

import {
  accountOf,
  assetFigure,
  owners,
  repositories,
  resetRepositories,
  TODAY,
  viewOf,
} from '@finance/application/service/GoalAccess/index.mocks';

import { AssertGoalItemUseCase } from './index';

let setup: AssertGoalItemUseCase;

beforeEach(async () => {
  resetRepositories();
  const module = await Test.createTestingModule({
    providers: [
      AssertGoalItemUseCase,
      { provide: 'IFinanceInboxRepository', useValue: repositories.inbox },
    ],
  }).compile();

  setup = module.get(AssertGoalItemUseCase);
});

export { accountOf, assetFigure, owners, repositories, setup, TODAY, viewOf };
