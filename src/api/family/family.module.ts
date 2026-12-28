import { Module } from '@nestjs/common';

import { ActivityModule } from '@activity/activity.module';
import { ApiTokenModule } from '@api-token/api-token.module';
import { FAMILY_OWNED_RECORDS_CHECKS } from '@api/family/v1/family-records-checks';
import { FamilyController } from '@api/family/v1/family.controller';
import { FamilyService } from '@api/family/v1/family.service';
import { FamilyModule } from '@family/family.module';
import { HasFinanceDataByOwnerUseCase } from '@finance/application/use-case/HasFinanceDataByOwnerUseCase';
import { FinanceModule } from '@finance/finance.module';
import { HasInvestmentsByOwnerUseCase } from '@investment/application/use-case/HasInvestmentsByOwnerUseCase';
import { InvestmentModule } from '@investment/investment.module';
import { NotificationModule } from '@notification/notification.module';
import { RoutineModule } from '@routine/routine.module';
import { HasStockItemsByOwnerUseCase } from '@stock/application/use-case/HasStockItemsByOwnerUseCase';
import { StockModule } from '@stock/stock.module';
import { TravelModule } from '@travel/travel.module';
import { UserModule } from '@user/user.module';

@Module({
  controllers: [FamilyController],
  imports: [
    ActivityModule,
    ApiTokenModule,
    FamilyModule,
    FinanceModule,
    InvestmentModule,
    NotificationModule,
    RoutineModule,
    StockModule,
    TravelModule,
    UserModule,
  ],
  providers: [
    FamilyService,
    {
      // One "does the family still own records?" check per owned module (409 on family delete).
      inject: [
        HasFinanceDataByOwnerUseCase,
        HasStockItemsByOwnerUseCase,
        HasInvestmentsByOwnerUseCase,
      ],
      provide: FAMILY_OWNED_RECORDS_CHECKS,
      useFactory: (
        hasFinanceData: HasFinanceDataByOwnerUseCase,
        hasStockItems: HasStockItemsByOwnerUseCase,
        hasInvestments: HasInvestmentsByOwnerUseCase,
      ) => [hasFinanceData, hasStockItems, hasInvestments],
    },
  ],
})
export class FamilyAPIModule {}
