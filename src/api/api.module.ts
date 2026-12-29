import { Module } from '@nestjs/common';

import { ActivityAPIModule } from '@api/activity/activity.module';
import { ApiTokenAPIModule } from '@api/api-token/api-token.module';
import { AuthAPIModule } from '@api/auth/auth.module';
import { UserExistsCheckModule } from '@api/auth/user-exists-check.module';
import { FamilyMemberAPIModule } from '@api/family-member/family-member.module';
import { FamilyAPIModule } from '@api/family/family.module';
import { ExternalProjectionModule } from '@api/finance/external-projection.module';
import { FinanceAPIModule } from '@api/finance/finance.module';
import { GoalExternalModule } from '@api/finance/goal-external.module';
import { ReinvestmentModule } from '@api/finance/reinvestment.module';
import { InvestmentAPIModule } from '@api/investment/investment.module';
import { NotificationAPIModule } from '@api/notification/notification.module';
import { RoutineAPIModule } from '@api/routine/routine.module';
import { StockAPIModule } from '@api/stock/stock.module';
import { TravelAPIModule } from '@api/travel/travel.module';
import { UserAPIModule } from '@api/user/user.module';
import { VersionAPIModule } from '@api/version/version.module';

import { HealthModule } from './health/health.module';

@Module({
  imports: [
    HealthModule,
    ActivityAPIModule,
    ExternalProjectionModule,
    GoalExternalModule,
    ReinvestmentModule,
    ApiTokenAPIModule,
    AuthAPIModule,
    FamilyAPIModule,
    FamilyMemberAPIModule,
    FinanceAPIModule,
    InvestmentAPIModule,
    NotificationAPIModule,
    RoutineAPIModule,
    StockAPIModule,
    TravelAPIModule,
    UserAPIModule,
    UserExistsCheckModule,
    VersionAPIModule,
  ],
})
export class ApiModule {}
