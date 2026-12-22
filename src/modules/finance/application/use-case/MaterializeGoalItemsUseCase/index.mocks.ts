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
import { FreezeGoalMonthsUseCase } from '@finance/application/use-case/FreezeGoalMonthsUseCase';

import { MaterializeGoalItemsUseCase } from './index';

let setup: MaterializeGoalItemsUseCase;

beforeEach(async () => {
  resetRepositories();
  const module = await Test.createTestingModule({
    providers: [
      MaterializeGoalItemsUseCase,
      { provide: 'IFinanceGoalRepository', useValue: repositories.goals },
      { provide: FreezeGoalMonthsUseCase, useValue: repositories.freeze },
      { provide: GoalStateService, useValue: repositories.state },
    ],
  }).compile();

  setup = module.get(MaterializeGoalItemsUseCase);
});

export { accountOf, assetFigure, owners, repositories, setup, TODAY, viewOf };
