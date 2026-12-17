import { Module } from '@nestjs/common';

import { AllocationController } from '@api/investment/v1/allocation.controller';
import { AllocationService } from '@api/investment/v1/allocation.service';
import { AnalysisController } from '@api/investment/v1/analysis.controller';
import { AnalysisService } from '@api/investment/v1/analysis.service';
import { ConversionController } from '@api/investment/v1/conversion.controller';
import { ConversionService } from '@api/investment/v1/conversion.service';
import { CorporateEventController } from '@api/investment/v1/corporate-event.controller';
import { CorporateEventService } from '@api/investment/v1/corporate-event.service';
import { DataSourceController } from '@api/investment/v1/data-source.controller';
import { DataSourceService } from '@api/investment/v1/data-source.service';
import { FixedIncomeController } from '@api/investment/v1/fixed-income.controller';
import { FixedIncomeService } from '@api/investment/v1/fixed-income.service';
import { IncomeSeriesController } from '@api/investment/v1/income-series.controller';
import { IncomeSeriesService } from '@api/investment/v1/income-series.service';
import { IncomeController } from '@api/investment/v1/income.controller';
import { IncomeService } from '@api/investment/v1/income.service';
import { InvestmentController } from '@api/investment/v1/investment.controller';
import { InvestmentService } from '@api/investment/v1/investment.service';
import { RefreshIncomeEventsJob } from '@api/investment/v1/job/RefreshIncomeEventsJob';
import { RefreshIncomeSeriesJob } from '@api/investment/v1/job/RefreshIncomeSeriesJob';
import { RefreshMarketIndexesJob } from '@api/investment/v1/job/RefreshMarketIndexesJob';
import { RefreshQuotesJob } from '@api/investment/v1/job/RefreshQuotesJob';
import { MarketIndexController } from '@api/investment/v1/market-index.controller';
import { MarketIndexService } from '@api/investment/v1/market-index.service';
import { ReinvestmentSettingsController } from '@api/investment/v1/reinvestment-settings.controller';
import { ReinvestmentSettingsService } from '@api/investment/v1/reinvestment-settings.service';
import { ReviewController } from '@api/investment/v1/review.controller';
import { ReviewService } from '@api/investment/v1/review.service';
import { FamilyModule } from '@family/family.module';
import { FinanceModule } from '@finance/finance.module';
import { InvestmentModule } from '@investment/investment.module';
import { NotificationModule } from '@notification/notification.module';
import { UserModule } from '@user/user.module';

@Module({
  controllers: [
    AllocationController,
    AnalysisController,
    ReviewController,
    InvestmentController,
    FixedIncomeController,
    IncomeController,
    IncomeSeriesController,
    CorporateEventController,
    ConversionController,
    MarketIndexController,
    ReinvestmentSettingsController,
    DataSourceController,
  ],
  imports: [FamilyModule, FinanceModule, InvestmentModule, NotificationModule, UserModule],
  providers: [
    AllocationService,
    AnalysisService,
    ReinvestmentSettingsService,
    ReviewService,
    ConversionService,
    CorporateEventService,
    DataSourceService,
    FixedIncomeService,
    IncomeSeriesService,
    IncomeService,
    InvestmentService,
    MarketIndexService,
    RefreshIncomeEventsJob,
    RefreshIncomeSeriesJob,
    RefreshMarketIndexesJob,
    RefreshQuotesJob,
  ],
})
export class InvestmentAPIModule {}
