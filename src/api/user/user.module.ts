import { Module } from '@nestjs/common';

import { ActivityModule } from '@activity/activity.module';
import { PurgeActivityByOwnerUseCase } from '@activity/application/use-case/PurgeActivityByOwnerUseCase';
import { AccountDeletionService } from '@api/user/v1/account-deletion.service';
import { OWNED_RECORDS_PURGES, OwnedRecordsPurgeEntry } from '@api/user/v1/owned-records-purges';
import { UserController } from '@api/user/v1/user.controller';
import { UserService } from '@api/user/v1/user.service';
import { FamilyModule } from '@family/family.module';
import { DeleteFinanceDataByOwnerUseCase } from '@finance/application/use-case/DeleteFinanceDataByOwnerUseCase';
import { FinanceModule } from '@finance/finance.module';
import { DeleteInvestmentsByOwnerUseCase } from '@investment/application/use-case/DeleteInvestmentsByOwnerUseCase';
import { InvestmentModule } from '@investment/investment.module';
import { DeleteNotificationsByUserUseCase } from '@notification/application/use-case/DeleteNotificationsByUserUseCase';
import { NotificationModule } from '@notification/notification.module';
import { DeleteRoutinesByOwnerUseCase } from '@routine/application/use-case/DeleteRoutinesByOwnerUseCase';
import { DeleteRoutineTemplatesByOwnerUseCase } from '@routine/application/use-case/DeleteRoutineTemplatesByOwnerUseCase';
import { RoutineModule } from '@routine/routine.module';
import { DeleteStockItemsByOwnerUseCase } from '@stock/application/use-case/DeleteStockItemsByOwnerUseCase';
import { StockModule } from '@stock/stock.module';
import { DeleteChecklistTemplatesByOwnerUseCase } from '@travel/application/use-case/DeleteChecklistTemplatesByOwnerUseCase';
import { DeletePackingTemplatesByOwnerUseCase } from '@travel/application/use-case/DeletePackingTemplatesByOwnerUseCase';
import { DeletePlaceCategoriesByOwnerUseCase } from '@travel/application/use-case/DeletePlaceCategoriesByOwnerUseCase';
import { DeleteTripsByOwnerUseCase } from '@travel/application/use-case/DeleteTripsByOwnerUseCase';
import { TravelModule } from '@travel/travel.module';
import { UserModule } from '@user/user.module';

@Module({
  controllers: [UserController],
  imports: [
    ActivityModule,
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
    AccountDeletionService,
    {
      // One "delete everything this owner holds" step per owned module. A new owned module appends its purge here.
      inject: [
        DeleteFinanceDataByOwnerUseCase,
        DeleteStockItemsByOwnerUseCase,
        DeleteInvestmentsByOwnerUseCase,
        DeleteTripsByOwnerUseCase,
        DeleteRoutinesByOwnerUseCase,
        DeleteRoutineTemplatesByOwnerUseCase,
        DeletePlaceCategoriesByOwnerUseCase,
        DeleteChecklistTemplatesByOwnerUseCase,
        DeletePackingTemplatesByOwnerUseCase,
        DeleteNotificationsByUserUseCase,
        PurgeActivityByOwnerUseCase,
      ],
      provide: OWNED_RECORDS_PURGES,
      useFactory: (
        deleteFinanceData: DeleteFinanceDataByOwnerUseCase,
        deleteStockItems: DeleteStockItemsByOwnerUseCase,
        deleteInvestments: DeleteInvestmentsByOwnerUseCase,
        deleteTrips: DeleteTripsByOwnerUseCase,
        deleteRoutines: DeleteRoutinesByOwnerUseCase,
        deleteRoutineTemplates: DeleteRoutineTemplatesByOwnerUseCase,
        deletePlaceCategories: DeletePlaceCategoriesByOwnerUseCase,
        deleteChecklistTemplates: DeleteChecklistTemplatesByOwnerUseCase,
        deletePackingTemplates: DeletePackingTemplatesByOwnerUseCase,
        deleteNotifications: DeleteNotificationsByUserUseCase,
        purgeActivity: PurgeActivityByOwnerUseCase,
      ): OwnedRecordsPurgeEntry[] => [
        { module: 'finance', purge: deleteFinanceData },
        { module: 'stock', purge: deleteStockItems },
        { module: 'investment', purge: deleteInvestments },
        { module: 'travel', purge: deleteTrips },
        // Spec 173: personal routines (tasks and assignee rows cascade; assignee rows elsewhere cascade by user FK).
        { module: 'routine', purge: deleteRoutines },
        // Spec 184: personal routine templates (their tasks cascade).
        { module: 'routine-templates', purge: deleteRoutineTemplates },
        // Spec 149: after the trips, so no place still uses a category (the FK restricts the delete).
        { module: 'travel-places', purge: deletePlaceCategories },
        { module: 'travel-checklist', purge: deleteChecklistTemplates },
        { module: 'travel-packing', purge: deletePackingTemplates },
        { module: 'notification', purge: deleteNotifications },
        { module: 'activity', purge: purgeActivity },
      ],
    },
    UserService,
  ],
})
export class UserAPIModule {}
