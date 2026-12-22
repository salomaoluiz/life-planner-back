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

import { GetGoalItemPanelsUseCase } from './index';

let setup: GetGoalItemPanelsUseCase;

beforeEach(async () => {
  resetRepositories();
  const module = await Test.createTestingModule({
    providers: [
      GetGoalItemPanelsUseCase,
      { provide: 'IFinanceGoalRepository', useValue: repositories.goals },
      { provide: GoalStateService, useValue: repositories.state },
    ],
  }).compile();

  setup = module.get(GetGoalItemPanelsUseCase);
});

export { accountOf, assetFigure, owners, repositories, setup, TODAY, viewOf };
