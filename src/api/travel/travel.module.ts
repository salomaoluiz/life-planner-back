import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';

import { TravelClosingSource } from '@api/notification/v1/collectors/TravelClosingSource';
import { TravelFxAlertSource } from '@api/notification/v1/collectors/TravelFxAlertSource';
import { TravelNoticeCollector } from '@api/notification/v1/collectors/TravelNoticeCollector';
import { TravelReminderSource } from '@api/notification/v1/collectors/TravelReminderSource';
import { AttachmentFilesService } from '@api/travel/v1/attachment-files.service';
import { BookingPaymentsService } from '@api/travel/v1/booking-payments.service';
import { ChecklistTemplateController } from '@api/travel/v1/checklist-template.controller';
import { ChecklistController } from '@api/travel/v1/checklist.controller';
import { ChecklistService } from '@api/travel/v1/checklist.service';
import { ItineraryController } from '@api/travel/v1/itinerary.controller';
import { ItineraryService } from '@api/travel/v1/itinerary.service';
import { TripAttachmentSweepJob } from '@api/travel/v1/job/TripAttachmentSweepJob';
import { TripWeatherCleanupJob } from '@api/travel/v1/job/TripWeatherCleanupJob';
import { PackingTemplateController } from '@api/travel/v1/packing-template.controller';
import { PackingController } from '@api/travel/v1/packing.controller';
import { PackingService } from '@api/travel/v1/packing.service';
import { PlaceController } from '@api/travel/v1/place.controller';
import { PlaceService } from '@api/travel/v1/place.service';
import { TripAttachmentController } from '@api/travel/v1/trip-attachment.controller';
import { TripAttachmentService } from '@api/travel/v1/trip-attachment.service';
import { TripBookingController } from '@api/travel/v1/trip-booking.controller';
import { TripBookingService } from '@api/travel/v1/trip-booking.service';
import { TripBudgetService } from '@api/travel/v1/trip-budget.service';
import { TripCalendarFeedController } from '@api/travel/v1/trip-calendar-feed.controller';
import { TripCalendarController } from '@api/travel/v1/trip-calendar.controller';
import { TripCalendarService } from '@api/travel/v1/trip-calendar.service';
import { TripClosingController } from '@api/travel/v1/trip-closing.controller';
import { TripClosingService } from '@api/travel/v1/trip-closing.service';
import { TripCurrencyController } from '@api/travel/v1/trip-currency.controller';
import { TripCurrencyService } from '@api/travel/v1/trip-currency.service';
import { TripDayService } from '@api/travel/v1/trip-day.service';
import { TripExpenseService } from '@api/travel/v1/trip-expense.service';
import { TripGeoInterceptor } from '@api/travel/v1/trip-geo.interceptor';
import { TripHomeController } from '@api/travel/v1/trip-home.controller';
import { TripHomeService } from '@api/travel/v1/trip-home.service';
import { TripNoticeController } from '@api/travel/v1/trip-notice.controller';
import { TripNoticeService } from '@api/travel/v1/trip-notice.service';
import { TripReportService } from '@api/travel/v1/trip-report.service';
import { TripSavingsGoalController } from '@api/travel/v1/trip-savings-goal.controller';
import { TripSavingsGoalService } from '@api/travel/v1/trip-savings-goal.service';
import { TripSettlementController } from '@api/travel/v1/trip-settlement.controller';
import { TripSettlementService } from '@api/travel/v1/trip-settlement.service';
import { TripSplitController } from '@api/travel/v1/trip-split.controller';
import { TripSplitService } from '@api/travel/v1/trip-split.service';
import { TripWalletValuationService } from '@api/travel/v1/trip-wallet-valuation.service';
import { TripWeatherService } from '@api/travel/v1/trip-weather.service';
import { TripController } from '@api/travel/v1/trip.controller';
import { TripService } from '@api/travel/v1/trip.service';
import { WeatherController } from '@api/travel/v1/weather.controller';
import { FamilyModule } from '@family/family.module';
import { FinanceModule } from '@finance/finance.module';
import { InvestmentModule } from '@investment/investment.module';
import { NotificationModule } from '@notification/notification.module';
import { EnvService } from '@shared/infra/env/env.service';
import { TravelModule } from '@travel/travel.module';
import { UserModule } from '@user/user.module';

@Module({
  controllers: [
    TripClosingController,
    TripCurrencyController,
    TripSavingsGoalController,
    TripSplitController,
    TripSettlementController,
    TripHomeController,
    WeatherController,
    TripNoticeController,
    ChecklistController,
    ChecklistTemplateController,
    PackingController,
    PackingTemplateController,
    TripCalendarFeedController,
    TripCalendarController,
    TripController,
    PlaceController,
    ItineraryController,
    TripBookingController,
    TripAttachmentController,
  ],
  imports: [
    FamilyModule,
    FinanceModule,
    InvestmentModule,
    NotificationModule,
    // Spec 152: the upload route keeps ONE file in memory, never larger than FILE_MAX_BYTES.
    MulterModule.registerAsync({
      inject: [EnvService],
      useFactory: (env: EnvService) => ({
        limits: { fields: 2, files: 1, fileSize: env.fileMaxBytes },
      }),
    }),
    TravelModule,
    UserModule,
  ],
  // Spec 157: the notification tick reads travel through these two (the notification module stays generic).
  exports: [
    TravelClosingSource,
    TravelFxAlertSource,
    TravelNoticeCollector,
    TravelReminderSource,
    // Spec 168 FR 22: the finance goals list shows the 161 goals read only.
    TripSavingsGoalService,
  ],
  providers: [
    AttachmentFilesService,
    BookingPaymentsService,
    ChecklistService,
    PackingService,
    ItineraryService,
    PlaceService,
    TripAttachmentService,
    TripAttachmentSweepJob,
    TripWeatherCleanupJob,
    TripBookingService,
    TripBudgetService,
    TripCalendarService,
    TripDayService,
    TripExpenseService,
    TripHomeService,
    TripNoticeService,
    TravelClosingSource,
    TravelFxAlertSource,
    TravelNoticeCollector,
    TravelReminderSource,
    TripReportService,
    TripService,
    TripSplitService,
    TripClosingService,
    TripCurrencyService,
    TripSavingsGoalService,
    TripWalletValuationService,
    TripSettlementService,
    TripWeatherService,
    TripGeoInterceptor,
  ],
})
export class TravelAPIModule {}
