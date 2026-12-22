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
import { GoalItemsGate } from '@finance/application/service/GoalItemsGate';
import { GoalStateService } from '@finance/application/service/GoalState';
import { GOAL_EXTERNAL_SOURCE } from '@finance/domain/repository';

import { GetGoalsUseCase } from './index';

let setup: GetGoalsUseCase;

beforeEach(async () => {
  resetRepositories();
  const module = await Test.createTestingModule({
    providers: [
      GetGoalsUseCase,
      { provide: 'IFinanceGoalRepository', useValue: repositories.goals },
      { provide: GOAL_EXTERNAL_SOURCE, useValue: repositories.external },
      { provide: GoalItemsGate, useValue: repositories.gate },
      { provide: GoalStateService, useValue: repositories.state },
    ],
  }).compile();

  setup = module.get(GetGoalsUseCase);
});

export { accountOf, assetFigure, owners, repositories, setup, TODAY, viewOf };
