import { Module } from '@nestjs/common';

import { FinanceInboxNoticeCollector } from '@api/notification/v1/collectors/FinanceInboxNoticeCollector';
import { FinanceNoticeCollector } from '@api/notification/v1/collectors/FinanceNoticeCollector';
import { InvestmentReviewNoticeCollector } from '@api/notification/v1/collectors/InvestmentReviewNoticeCollector';
import { MarketDataNoticeCollector } from '@api/notification/v1/collectors/MarketDataNoticeCollector';
import { RoutineNoticeCollector } from '@api/notification/v1/collectors/RoutineNoticeCollector';
import { RoutineReminderSource } from '@api/notification/v1/collectors/RoutineReminderSource';
import { RoutineReportNoticeCollector } from '@api/notification/v1/collectors/RoutineReportNoticeCollector';
import { RoutineTurnAlertSource } from '@api/notification/v1/collectors/RoutineTurnAlertSource';
import { StockNoticeCollector } from '@api/notification/v1/collectors/StockNoticeCollector';
import { NotificationTickJob } from '@api/notification/v1/job/NotificationTickJob';
import { NotificationDeliveryController } from '@api/notification/v1/notification-delivery.controller';
import { NotificationDeliveryService } from '@api/notification/v1/notification-delivery.service';
import { NotificationDeviceController } from '@api/notification/v1/notification-device.controller';
import { NotificationDeviceService } from '@api/notification/v1/notification-device.service';
import { NotificationTickService } from '@api/notification/v1/notification-tick.service';
import { NotificationController } from '@api/notification/v1/notification.controller';
import { NotificationService } from '@api/notification/v1/notification.service';
import { TravelAPIModule } from '@api/travel/travel.module';
import { FamilyModule } from '@family/family.module';
import { FinanceModule } from '@finance/finance.module';
import { InvestmentModule } from '@investment/investment.module';
import { NotificationModule } from '@notification/notification.module';
import { RoutineModule } from '@routine/routine.module';
import { StockModule } from '@stock/stock.module';
import { UserModule } from '@user/user.module';

// Spec 124: the single entrance of the notification module. It aggregates family, stock and finance (the collectors and
// the tick), the modules themselves never depend on each other.
@Module({
  controllers: [
    NotificationController,
    NotificationDeliveryController,
    NotificationDeviceController,
  ],
  imports: [
    FamilyModule,
    FinanceModule,
    InvestmentModule,
    NotificationModule,
    RoutineModule,
    StockModule,
    TravelAPIModule,
    UserModule,
  ],
  providers: [
    FinanceInboxNoticeCollector,
    FinanceNoticeCollector,
    InvestmentReviewNoticeCollector,
    MarketDataNoticeCollector,
    NotificationDeliveryService,
    NotificationDeviceService,
    NotificationService,
    NotificationTickJob,
    NotificationTickService,
    RoutineNoticeCollector,
    RoutineReminderSource,
    RoutineReportNoticeCollector,
    RoutineTurnAlertSource,
    StockNoticeCollector,
  ],
})
export class NotificationAPIModule {}
