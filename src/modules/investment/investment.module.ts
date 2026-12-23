import { Module } from '@nestjs/common';

import { AnalysisGroupSync } from '@investment/application/service/AnalysisGroupSync';
import { DataSourceAccess } from '@investment/application/service/DataSourceAccess';
import { HistoryBackfill } from '@investment/application/service/HistoryBackfill';
import { IncomeSeriesGate } from '@investment/application/service/IncomeSeriesGate';
import { IndexSeriesLoader } from '@investment/application/service/IndexSeriesLoader';
import { MarketDataGate } from '@investment/application/service/MarketDataGate';
import { QuoteContextLoader } from '@investment/application/service/QuoteContext';
import { QuoteFetcher } from '@investment/application/service/QuoteFetcher';
import { ReviewAgendaSync } from '@investment/application/service/ReviewAgendaSync';
import { SourceChain } from '@investment/application/service/SourceChain';
import { TickerValidator } from '@investment/application/service/TickerValidator';
import { ApproveEventSuggestionUseCase } from '@investment/application/use-case/ApproveEventSuggestionUseCase';
import { ApproveIncomeSuggestionUseCase } from '@investment/application/use-case/ApproveIncomeSuggestionUseCase';
import { BackfillAssetSectorsUseCase } from '@investment/application/use-case/BackfillAssetSectorsUseCase';
import { CopyAnalysisGroupsUseCase } from '@investment/application/use-case/CopyAnalysisGroupsUseCase';
import { CreateAnalysisGroupUseCase } from '@investment/application/use-case/CreateAnalysisGroupUseCase';
import { CreateAssetUseCase } from '@investment/application/use-case/CreateAssetUseCase';
import { CreateConversionUseCase } from '@investment/application/use-case/CreateConversionUseCase';
import { CreateEventUseCase } from '@investment/application/use-case/CreateEventUseCase';
import { CreateFixedIncomeContributionUseCase } from '@investment/application/use-case/CreateFixedIncomeContributionUseCase';
import { CreateFixedIncomeRateUseCase } from '@investment/application/use-case/CreateFixedIncomeRateUseCase';
import { CreateFixedIncomeRedemptionUseCase } from '@investment/application/use-case/CreateFixedIncomeRedemptionUseCase';
import { CreateFixedIncomeTitleUseCase } from '@investment/application/use-case/CreateFixedIncomeTitleUseCase';
import { CreateFractionSaleUseCase } from '@investment/application/use-case/CreateFractionSaleUseCase';
import { CreateIncomeSeriesUseCase } from '@investment/application/use-case/CreateIncomeSeriesUseCase';
import { CreateIncomeUseCase } from '@investment/application/use-case/CreateIncomeUseCase';
import { CreateOperationUseCase } from '@investment/application/use-case/CreateOperationUseCase';
import { DeleteAssetUseCase } from '@investment/application/use-case/DeleteAssetUseCase';
import { DeleteConversionUseCase } from '@investment/application/use-case/DeleteConversionUseCase';
import { DeleteFixedIncomeAdjustmentUseCase } from '@investment/application/use-case/DeleteFixedIncomeAdjustmentUseCase';
import { DeleteFixedIncomeRateUseCase } from '@investment/application/use-case/DeleteFixedIncomeRateUseCase';
import { DeleteIncomeUseCase } from '@investment/application/use-case/DeleteIncomeUseCase';
import { DeleteInvestmentsByOwnerUseCase } from '@investment/application/use-case/DeleteInvestmentsByOwnerUseCase';
import { DeleteOperationUseCase } from '@investment/application/use-case/DeleteOperationUseCase';
import { DeleteValuationUseCase } from '@investment/application/use-case/DeleteValuationUseCase';
import { FetchMarketEventsUseCase } from '@investment/application/use-case/FetchMarketEventsUseCase';
import { FindDueReviewsForOwnersUseCase } from '@investment/application/use-case/FindDueReviewsForOwnersUseCase';
import { FindIncomeByTransactionIdUseCase } from '@investment/application/use-case/FindIncomeByTransactionIdUseCase';
import { FindOperationByTransactionIdUseCase } from '@investment/application/use-case/FindOperationByTransactionIdUseCase';
import { GetAllocationUseCase } from '@investment/application/use-case/GetAllocationUseCase';
import { GetAnalysisGroupsUseCase } from '@investment/application/use-case/GetAnalysisGroupsUseCase';
import { GetAssetAnalysisFormUseCase } from '@investment/application/use-case/GetAssetAnalysisFormUseCase';
import { GetAssetAnalysisHistoryUseCase } from '@investment/application/use-case/GetAssetAnalysisHistoryUseCase';
import { GetAssetAnalysisUseCase } from '@investment/application/use-case/GetAssetAnalysisUseCase';
import { GetAssetByIdUseCase } from '@investment/application/use-case/GetAssetByIdUseCase';
import { GetAssetReviewsUseCase } from '@investment/application/use-case/GetAssetReviewsUseCase';
import { GetAssetsUseCase } from '@investment/application/use-case/GetAssetsUseCase';
import { GetAssetValuesAtUseCase } from '@investment/application/use-case/GetAssetValuesAtUseCase';
import { GetConversionByIdUseCase } from '@investment/application/use-case/GetConversionByIdUseCase';
import { GetDataSourcesUseCase } from '@investment/application/use-case/GetDataSourcesUseCase';
import { GetEventSuggestionsUseCase } from '@investment/application/use-case/GetEventSuggestionsUseCase';
import { GetFxRateForDateUseCase } from '@investment/application/use-case/GetFxRateForDateUseCase';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { GetIncomeByIdUseCase } from '@investment/application/use-case/GetIncomeByIdUseCase';
import { GetIncomeDefaultsUseCase } from '@investment/application/use-case/GetIncomeDefaultsUseCase';
import { GetIncomeSeriesByIdUseCase } from '@investment/application/use-case/GetIncomeSeriesByIdUseCase';
import { GetIncomeSeriesProjectionsUseCase } from '@investment/application/use-case/GetIncomeSeriesProjectionsUseCase';
import { GetIncomeSeriesUseCase } from '@investment/application/use-case/GetIncomeSeriesUseCase';
import { GetIncomeSuggestionsUseCase } from '@investment/application/use-case/GetIncomeSuggestionsUseCase';
import { GetIncomesUseCase } from '@investment/application/use-case/GetIncomesUseCase';
import { GetInvestmentsDashboardUseCase } from '@investment/application/use-case/GetInvestmentsDashboardUseCase';
import { GetInvestmentsHomeSummaryUseCase } from '@investment/application/use-case/GetInvestmentsHomeSummaryUseCase';
import { GetMarketDataNoticesUseCase } from '@investment/application/use-case/GetMarketDataNoticesUseCase';
import { GetMarketIndexesUseCase } from '@investment/application/use-case/GetMarketIndexesUseCase';
import { GetMarketIndexHistoryUseCase } from '@investment/application/use-case/GetMarketIndexHistoryUseCase';
import { GetMatrixTemplateUseCase } from '@investment/application/use-case/GetMatrixTemplateUseCase';
import { GetPlannedIncomesByMonthUseCase } from '@investment/application/use-case/GetPlannedIncomesByMonthUseCase';
import { GetPriceHistoryUseCase } from '@investment/application/use-case/GetPriceHistoryUseCase';
import { GetReinvestmentTotalsUseCase } from '@investment/application/use-case/GetReinvestmentTotalsUseCase';
import { GetReviewContextUseCase } from '@investment/application/use-case/GetReviewContextUseCase';
import { GetReviewsSummaryUseCase } from '@investment/application/use-case/GetReviewsSummaryUseCase';
import { GetReviewsUseCase } from '@investment/application/use-case/GetReviewsUseCase';
import { HasInvestmentsByOwnerUseCase } from '@investment/application/use-case/HasInvestmentsByOwnerUseCase';
import { ImportMatrixTemplateUseCase } from '@investment/application/use-case/ImportMatrixTemplateUseCase';
import { MarkAssetReviewedUseCase } from '@investment/application/use-case/MarkAssetReviewedUseCase';
import { MaterializeIncomeSeriesUseCase } from '@investment/application/use-case/MaterializeIncomeSeriesUseCase';
import { PostponeReviewUseCase } from '@investment/application/use-case/PostponeReviewUseCase';
import { PreviewFixedIncomeRedemptionUseCase } from '@investment/application/use-case/PreviewFixedIncomeRedemptionUseCase';
import { PreviewIncomeSeriesUseCase } from '@investment/application/use-case/PreviewIncomeSeriesUseCase';
import { ReceiveIncomeUseCase } from '@investment/application/use-case/ReceiveIncomeUseCase';
import { RefreshCorporateEventsUseCase } from '@investment/application/use-case/RefreshCorporateEventsUseCase';
import { RefreshIncomeEventsUseCase } from '@investment/application/use-case/RefreshIncomeEventsUseCase';
import { RefreshIncomeSeriesUseCase } from '@investment/application/use-case/RefreshIncomeSeriesUseCase';
import { RefreshMarketIndexesNowUseCase } from '@investment/application/use-case/RefreshMarketIndexesNowUseCase';
import { RefreshMarketIndexesUseCase } from '@investment/application/use-case/RefreshMarketIndexesUseCase';
import { RefreshQuotesNowUseCase } from '@investment/application/use-case/RefreshQuotesNowUseCase';
import { RefreshTrackedQuotesUseCase } from '@investment/application/use-case/RefreshTrackedQuotesUseCase';
import { RejectEventSuggestionUseCase } from '@investment/application/use-case/RejectEventSuggestionUseCase';
import { RejectIncomeSuggestionUseCase } from '@investment/application/use-case/RejectIncomeSuggestionUseCase';
import { ReorderAnalysisGroupsUseCase } from '@investment/application/use-case/ReorderAnalysisGroupsUseCase';
import { SearchTickersUseCase } from '@investment/application/use-case/SearchTickersUseCase';
import { SetAllocationTargetsUseCase } from '@investment/application/use-case/SetAllocationTargetsUseCase';
import { SetAssetAnalysisGroupsUseCase } from '@investment/application/use-case/SetAssetAnalysisGroupsUseCase';
import { SetContributionSettingsUseCase } from '@investment/application/use-case/SetContributionSettingsUseCase';
import { SetReviewSettingsUseCase } from '@investment/application/use-case/SetReviewSettingsUseCase';
import { SimulateContributionUseCase } from '@investment/application/use-case/SimulateContributionUseCase';
import { SimulateFixedIncomeUseCase } from '@investment/application/use-case/SimulateFixedIncomeUseCase';
import { TestDataSourceUseCase } from '@investment/application/use-case/TestDataSourceUseCase';
import { UndoPostponeReviewUseCase } from '@investment/application/use-case/UndoPostponeReviewUseCase';
import { UpdateAnalysisGroupUseCase } from '@investment/application/use-case/UpdateAnalysisGroupUseCase';
import { UpdateAssetUseCase } from '@investment/application/use-case/UpdateAssetUseCase';
import { UpdateConversionUseCase } from '@investment/application/use-case/UpdateConversionUseCase';
import { UpdateFixedIncomeRateUseCase } from '@investment/application/use-case/UpdateFixedIncomeRateUseCase';
import { UpdateIncomeSeriesUseCase } from '@investment/application/use-case/UpdateIncomeSeriesUseCase';
import { UpdateIncomeUseCase } from '@investment/application/use-case/UpdateIncomeUseCase';
import { UpdateOperationUseCase } from '@investment/application/use-case/UpdateOperationUseCase';
import { UpsertFixedIncomeAdjustmentUseCase } from '@investment/application/use-case/UpsertFixedIncomeAdjustmentUseCase';
import { UpsertFixedIncomeTermsUseCase } from '@investment/application/use-case/UpsertFixedIncomeTermsUseCase';
import { UpsertValuationUseCase } from '@investment/application/use-case/UpsertValuationUseCase';
import { AllocationDatasource } from '@investment/data/datasource/AllocationDatasource';
import { AnalysisDatasource } from '@investment/data/datasource/AnalysisDatasource';
import { CorporateEventDatasource } from '@investment/data/datasource/CorporateEventDatasource';
import { IncomeDatasource } from '@investment/data/datasource/IncomeDatasource';
import { IncomeSeriesDatasource } from '@investment/data/datasource/IncomeSeriesDatasource';
import { InvestmentDatasource } from '@investment/data/datasource/InvestmentDatasource';
import { MarketDataDatasource } from '@investment/data/datasource/MarketDataDatasource';
import { MarketIndexDatasource } from '@investment/data/datasource/MarketIndexDatasource';
import { QuoteDatasource } from '@investment/data/datasource/QuoteDatasource';
import { ReviewDatasource } from '@investment/data/datasource/ReviewDatasource';
import { AllocationRepository } from '@investment/data/repository/AllocationRepository';
import { AnalysisRepository } from '@investment/data/repository/AnalysisRepository';
import { CorporateEventRepository } from '@investment/data/repository/CorporateEventRepository';
import { IncomeRepository } from '@investment/data/repository/IncomeRepository';
import { IncomeSeriesRepository } from '@investment/data/repository/IncomeSeriesRepository';
import { InvestmentRepository } from '@investment/data/repository/InvestmentRepository';
import { MarketDataRepository } from '@investment/data/repository/MarketDataRepository';
import { MarketIndexRepository } from '@investment/data/repository/MarketIndexRepository';
import { QuoteRepository } from '@investment/data/repository/QuoteRepository';
import { ReviewRepository } from '@investment/data/repository/ReviewRepository';

const services = [
  AnalysisGroupSync,
  ReviewAgendaSync,
  IncomeSeriesGate,
  HistoryBackfill,
  IndexSeriesLoader,
  QuoteContextLoader,
  DataSourceAccess,
  MarketDataGate,
  QuoteFetcher,
  SourceChain,
  TickerValidator,
];
const useCases = [
  CopyAnalysisGroupsUseCase,
  CreateAnalysisGroupUseCase,
  GetAnalysisGroupsUseCase,
  GetAssetAnalysisFormUseCase,
  GetAssetAnalysisHistoryUseCase,
  GetAssetAnalysisUseCase,
  GetMatrixTemplateUseCase,
  ImportMatrixTemplateUseCase,
  ReorderAnalysisGroupsUseCase,
  SetAssetAnalysisGroupsUseCase,
  UpdateAnalysisGroupUseCase,
  GetMarketDataNoticesUseCase,
  GetDataSourcesUseCase,
  TestDataSourceUseCase,
  CreateIncomeSeriesUseCase,
  GetIncomeSeriesByIdUseCase,
  GetIncomeSeriesProjectionsUseCase,
  GetIncomeSeriesUseCase,
  MaterializeIncomeSeriesUseCase,
  PreviewIncomeSeriesUseCase,
  RefreshIncomeSeriesUseCase,
  UpdateIncomeSeriesUseCase,
  ApproveEventSuggestionUseCase,
  ApproveIncomeSuggestionUseCase,
  CreateConversionUseCase,
  CreateEventUseCase,
  CreateFractionSaleUseCase,
  DeleteConversionUseCase,
  GetConversionByIdUseCase,
  UpdateConversionUseCase,
  CreateIncomeUseCase,
  DeleteIncomeUseCase,
  FindIncomeByTransactionIdUseCase,
  GetEventSuggestionsUseCase,
  GetIncomeByIdUseCase,
  GetIncomeDefaultsUseCase,
  GetIncomeSuggestionsUseCase,
  GetIncomesUseCase,
  GetInvestmentsDashboardUseCase,
  GetAssetValuesAtUseCase,
  GetInvestmentsHomeSummaryUseCase,
  GetReinvestmentTotalsUseCase,
  GetPlannedIncomesByMonthUseCase,
  GetMarketIndexesUseCase,
  GetMarketIndexHistoryUseCase,
  ReceiveIncomeUseCase,
  FetchMarketEventsUseCase,
  RefreshCorporateEventsUseCase,
  RefreshIncomeEventsUseCase,
  RefreshMarketIndexesNowUseCase,
  RefreshMarketIndexesUseCase,
  RejectEventSuggestionUseCase,
  RejectIncomeSuggestionUseCase,
  UpdateIncomeUseCase,
  PreviewFixedIncomeRedemptionUseCase,
  SimulateFixedIncomeUseCase,
  CreateFixedIncomeRedemptionUseCase,
  CreateFixedIncomeContributionUseCase,
  CreateFixedIncomeTitleUseCase,
  UpsertFixedIncomeTermsUseCase,
  CreateFixedIncomeRateUseCase,
  UpdateFixedIncomeRateUseCase,
  DeleteFixedIncomeRateUseCase,
  UpsertFixedIncomeAdjustmentUseCase,
  DeleteFixedIncomeAdjustmentUseCase,
  BackfillAssetSectorsUseCase,
  CreateAssetUseCase,
  CreateOperationUseCase,
  DeleteAssetUseCase,
  DeleteInvestmentsByOwnerUseCase,
  DeleteOperationUseCase,
  DeleteValuationUseCase,
  FindOperationByTransactionIdUseCase,
  GetAssetByIdUseCase,
  FindDueReviewsForOwnersUseCase,
  GetAllocationUseCase,
  GetAssetReviewsUseCase,
  GetAssetsUseCase,
  GetReviewContextUseCase,
  GetReviewsSummaryUseCase,
  GetReviewsUseCase,
  MarkAssetReviewedUseCase,
  PostponeReviewUseCase,
  SetReviewSettingsUseCase,
  UndoPostponeReviewUseCase,
  GetFxRateForDateUseCase,
  GetFxRatesOnOrBeforeUseCase,
  GetPriceHistoryUseCase,
  SetAllocationTargetsUseCase,
  SetContributionSettingsUseCase,
  SimulateContributionUseCase,
  HasInvestmentsByOwnerUseCase,
  RefreshQuotesNowUseCase,
  RefreshTrackedQuotesUseCase,
  SearchTickersUseCase,
  UpdateAssetUseCase,
  UpdateOperationUseCase,
  UpsertValuationUseCase,
];

@Module({
  exports: [...useCases],
  providers: [
    ...services,
    ...useCases,
    { provide: 'IAnalysisRepository', useClass: AnalysisRepository },
    { provide: 'IAnalysisDatasource', useClass: AnalysisDatasource },
    { provide: 'IReviewRepository', useClass: ReviewRepository },
    { provide: 'IReviewDatasource', useClass: ReviewDatasource },
    { provide: 'IAllocationRepository', useClass: AllocationRepository },
    { provide: 'IAllocationDatasource', useClass: AllocationDatasource },
    { provide: 'IInvestmentRepository', useClass: InvestmentRepository },
    { provide: 'IInvestmentDatasource', useClass: InvestmentDatasource },
    { provide: 'ICorporateEventRepository', useClass: CorporateEventRepository },
    { provide: 'ICorporateEventDatasource', useClass: CorporateEventDatasource },
    { provide: 'IIncomeRepository', useClass: IncomeRepository },
    { provide: 'IIncomeDatasource', useClass: IncomeDatasource },
    { provide: 'IIncomeSeriesRepository', useClass: IncomeSeriesRepository },
    { provide: 'IIncomeSeriesDatasource', useClass: IncomeSeriesDatasource },
    { provide: 'IMarketIndexRepository', useClass: MarketIndexRepository },
    { provide: 'IMarketIndexDatasource', useClass: MarketIndexDatasource },
    { provide: 'IMarketDataDatasource', useClass: MarketDataDatasource },
    { provide: 'IMarketDataRepository', useClass: MarketDataRepository },
    { provide: 'IQuoteRepository', useClass: QuoteRepository },
    { provide: 'IQuoteDatasource', useClass: QuoteDatasource },
  ],
})
export class InvestmentModule {}
