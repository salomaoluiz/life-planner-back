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
import { GoalStateService } from '@finance/application/service/GoalState';

import { SkipGoalMonthUseCase } from './index';

let setup: SkipGoalMonthUseCase;

beforeEach(async () => {
  resetRepositories();
  const module = await Test.createTestingModule({
    providers: [
      SkipGoalMonthUseCase,
      { provide: 'IFinanceGoalRepository', useValue: repositories.goals },
      { provide: GoalStateService, useValue: repositories.state },
    ],
  }).compile();

  setup = module.get(SkipGoalMonthUseCase);
});

export { accountOf, assetFigure, owners, repositories, setup, TODAY, viewOf };
