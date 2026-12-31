import { Module } from '@nestjs/common';

import { ActivityModule } from '@activity/activity.module';
import { AccountController } from '@api/finance/v1/account.controller';
import { AccountService } from '@api/finance/v1/account.service';
import { CardCreditController } from '@api/finance/v1/card-credit.controller';
import { CardCreditService } from '@api/finance/v1/card-credit.service';
import { CategoryIconController } from '@api/finance/v1/category-icon.controller';
import { CategoryIconService } from '@api/finance/v1/category-icon.service';
import { CategoryController } from '@api/finance/v1/category.controller';
import { CategoryService } from '@api/finance/v1/category.service';
import { CreditCardController } from '@api/finance/v1/credit-card.controller';
import { CreditCardService } from '@api/finance/v1/credit-card.service';
import { DashboardController } from '@api/finance/v1/dashboard.controller';
import { DashboardService } from '@api/finance/v1/dashboard.service';
import { DescriptionDictionaryController } from '@api/finance/v1/description-dictionary.controller';
import { DescriptionDictionaryService } from '@api/finance/v1/description-dictionary.service';
import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import { FinancingLookupsService } from '@api/finance/v1/financing-lookups.service';
import { FinancingController } from '@api/finance/v1/financing.controller';
import { FinancingService } from '@api/finance/v1/financing.service';
import { FxRateController } from '@api/finance/v1/fx-rate.controller';
import { FxRateService } from '@api/finance/v1/fx-rate.service';
import { GoalController } from '@api/finance/v1/goal.controller';
import { GoalService } from '@api/finance/v1/goal.service';
import { InboxUpcomingService } from '@api/finance/v1/inbox-upcoming.service';
import { InboxController } from '@api/finance/v1/inbox.controller';
import { InboxService } from '@api/finance/v1/inbox.service';
import { InstallmentPlanController } from '@api/finance/v1/installment-plan.controller';
import { InstallmentPlanService } from '@api/finance/v1/installment-plan.service';
import { InvoiceController } from '@api/finance/v1/invoice.controller';
import { InvoiceService } from '@api/finance/v1/invoice.service';
import { FinanceGoalItemsJob } from '@api/finance/v1/job/FinanceGoalItemsJob';
import { FinanceInboxCleanupJob } from '@api/finance/v1/job/FinanceInboxCleanupJob';
import { FinancingInstallmentsJob } from '@api/finance/v1/job/FinancingInstallmentsJob';
import { MonthController } from '@api/finance/v1/month.controller';
import { MonthService } from '@api/finance/v1/month.service';
import { RecurrenceProjectionController } from '@api/finance/v1/recurrence-projection.controller';
import { RecurrenceController } from '@api/finance/v1/recurrence.controller';
import { RecurrenceService } from '@api/finance/v1/recurrence.service';
import { RoutineLookupsService } from '@api/finance/v1/routine-lookups.service';
import { SplitLookupsService } from '@api/finance/v1/split-lookups.service';
import { SplitController } from '@api/finance/v1/split.controller';
import { SplitService } from '@api/finance/v1/split.service';
import { TagController } from '@api/finance/v1/tag.controller';
import { TagService } from '@api/finance/v1/tag.service';
import { TransactionCsvController } from '@api/finance/v1/transaction-csv.controller';
import { TransactionCsvService } from '@api/finance/v1/transaction-csv.service';
import { TransactionController } from '@api/finance/v1/transaction.controller';
import { TransactionService } from '@api/finance/v1/transaction.service';
import { TransferLookupsService } from '@api/finance/v1/transfer-lookups.service';
import { TransferController } from '@api/finance/v1/transfer.controller';
import { TransferService } from '@api/finance/v1/transfer.service';
import { TripLinkService } from '@api/finance/v1/trip-link.service';
import { TripLookupsService } from '@api/finance/v1/trip-lookups.service';
import { UpcomingController } from '@api/finance/v1/upcoming.controller';
import { UpcomingService } from '@api/finance/v1/upcoming.service';
import { FamilyModule } from '@family/family.module';
import { FinanceModule } from '@finance/finance.module';
import { InvestmentModule } from '@investment/investment.module';
import { NotificationModule } from '@notification/notification.module';
import { RoutineModule } from '@routine/routine.module';
import { TravelModule } from '@travel/travel.module';
import { UserModule } from '@user/user.module';

@Module({
  // InvoiceController first: its static `credit-cards/invoices` route must win over CreditCardController's `:id`;
  // RecurrenceProjectionController before RecurrenceController for the same reason.
  controllers: [
    AccountController,
    CardCreditController,
    CategoryController,
    CategoryIconController,
    InvoiceController,
    // Spec 165: `GET finance/inbox/count` is declared before any `:id` route of its own controller.
    FinancingController,
    GoalController,
    InboxController,
    FxRateController,
    MonthController,
    CreditCardController,
    DashboardController,
    InstallmentPlanController,
    RecurrenceProjectionController,
    RecurrenceController,
    TagController,
    TransactionCsvController,
    // Before TransactionController: `GET transactions/description-dictionary` must not be read as `:id` (spec 129).
    DescriptionDictionaryController,
    TransactionController,
    SplitController,
    TransferController,
    UpcomingController,
  ],
  imports: [
    ActivityModule,
    FamilyModule,
    FinanceModule,
    InvestmentModule,
    NotificationModule,
    // Spec 187: the routine MODULE (never `RoutineAPIModule`: no circular API-module imports) for `GetRoutineLookupsUseCase`.
    RoutineModule,
    TravelModule,
    UserModule,
  ],
  providers: [
    AccountService,
    TripLinkService,
    TripLookupsService,
    RoutineLookupsService,
    CardCreditService,
    CategoryIconService,
    FxRateService,
    CategoryService,
    CreditCardService,
    DashboardService,
    FinanceAccessService,
    FinanceGoalItemsJob,
    FinanceInboxCleanupJob,
    FinancingInstallmentsJob,
    FinancingLookupsService,
    FinancingService,
    GoalService,
    InboxService,
    InboxUpcomingService,
    InstallmentPlanService,
    InvoiceService,
    MonthService,
    RecurrenceService,
    TagService,
    TransactionCsvService,
    TransactionService,
    SplitLookupsService,
    SplitService,
    TransferLookupsService,
    TransferService,
    DescriptionDictionaryService,
    UpcomingService,
  ],
})
export class FinanceAPIModule {}
