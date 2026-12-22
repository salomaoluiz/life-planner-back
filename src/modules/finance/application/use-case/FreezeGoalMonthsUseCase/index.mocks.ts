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
import { GoalFiguresService } from '@finance/application/service/GoalFigures';

import { FreezeGoalMonthsUseCase } from './index';

let setup: FreezeGoalMonthsUseCase;

beforeEach(async () => {
  resetRepositories();
  const module = await Test.createTestingModule({
    providers: [
      FreezeGoalMonthsUseCase,
      { provide: 'IFinanceGoalRepository', useValue: repositories.goals },
      { provide: 'IFinanceInboxRepository', useValue: repositories.inbox },
      { provide: GoalFiguresService, useValue: repositories.figures },
    ],
  }).compile();

  setup = module.get(FreezeGoalMonthsUseCase);
});

export { accountOf, assetFigure, owners, repositories, setup, TODAY, viewOf };
