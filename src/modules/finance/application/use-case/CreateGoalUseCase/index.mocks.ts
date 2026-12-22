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
import { GoalStateService } from '@finance/application/service/GoalState';
import { GOAL_EXTERNAL_SOURCE } from '@finance/domain/repository';

import { CreateGoalUseCase } from './index';

let setup: CreateGoalUseCase;

beforeEach(async () => {
  resetRepositories();
  const module = await Test.createTestingModule({
    providers: [
      CreateGoalUseCase,
      { provide: 'IFinanceAccountRepository', useValue: repositories.accounts },
      { provide: 'IFinanceGoalRepository', useValue: repositories.goals },
      { provide: GOAL_EXTERNAL_SOURCE, useValue: repositories.external },
      { provide: GoalFiguresService, useValue: repositories.figures },
      { provide: GoalStateService, useValue: repositories.state },
    ],
  }).compile();

  setup = module.get(CreateGoalUseCase);
});

export { accountOf, assetFigure, owners, repositories, setup, TODAY, viewOf };
