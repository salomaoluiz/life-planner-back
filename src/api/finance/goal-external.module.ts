import { Global, Module } from '@nestjs/common';

import { GoalExternalSource } from '@api/finance/v1/goal-external.source';
import { TravelAPIModule } from '@api/travel/travel.module';
import { GOAL_EXTERNAL_SOURCE } from '@finance/domain/repository';
import { InvestmentModule } from '@investment/investment.module';
import { TravelModule } from '@travel/travel.module';

// Spec 168: binds finance's `IGoalExternalSource` port to the investment asset values and the 161 trip goals. Global so the
// finance use cases (declared in `FinanceModule`) can inject it without importing other modules: `src/api` aggregates
// (same pattern as `ExternalProjectionModule`).
@Global()
@Module({
  exports: [GOAL_EXTERNAL_SOURCE],
  imports: [InvestmentModule, TravelAPIModule, TravelModule],
  providers: [
    GoalExternalSource,
    { provide: GOAL_EXTERNAL_SOURCE, useExisting: GoalExternalSource },
  ],
})
export class GoalExternalModule {}
