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

import { DeleteGoalUseCase } from './index';

let setup: DeleteGoalUseCase;

beforeEach(async () => {
  resetRepositories();
  const module = await Test.createTestingModule({
    providers: [
      DeleteGoalUseCase,
      { provide: 'IFinanceGoalRepository', useValue: repositories.goals },
    ],
  }).compile();

  setup = module.get(DeleteGoalUseCase);
});

export { accountOf, assetFigure, owners, repositories, setup, TODAY, viewOf };
