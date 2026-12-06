import { Module } from '@nestjs/common';

import { TripBudgetService } from '@api/travel/v1/trip-budget.service';
import { TripDayService } from '@api/travel/v1/trip-day.service';
import { TripExpenseService } from '@api/travel/v1/trip-expense.service';
import { TripReportService } from '@api/travel/v1/trip-report.service';
import { TripController } from '@api/travel/v1/trip.controller';
import { TripService } from '@api/travel/v1/trip.service';
import { FamilyModule } from '@family/family.module';
import { FinanceModule } from '@finance/finance.module';
import { InvestmentModule } from '@investment/investment.module';
import { TravelModule } from '@travel/travel.module';
import { UserModule } from '@user/user.module';

@Module({
  controllers: [TripController],
  imports: [FamilyModule, FinanceModule, InvestmentModule, TravelModule, UserModule],
  providers: [
    TripBudgetService,
    TripDayService,
    TripExpenseService,
    TripReportService,
    TripService,
  ],
})
export class TravelAPIModule {}
