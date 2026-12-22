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
import { GOAL_EXTERNAL_SOURCE } from '@finance/domain/repository';

import { PreviewGoalUseCase } from './index';

let setup: PreviewGoalUseCase;

beforeEach(async () => {
  resetRepositories();
  const module = await Test.createTestingModule({
    providers: [
      PreviewGoalUseCase,
      { provide: 'IFinanceGoalRepository', useValue: repositories.goals },
      { provide: GOAL_EXTERNAL_SOURCE, useValue: repositories.external },
      { provide: GoalFiguresService, useValue: repositories.figures },
    ],
  }).compile();

  setup = module.get(PreviewGoalUseCase);
});

export { accountOf, assetFigure, owners, repositories, setup, TODAY, viewOf };
