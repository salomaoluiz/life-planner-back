import { Module } from '@nestjs/common';

import { FinancingStateService } from '@finance/application/service/FinancingState';
import { GoalFiguresService } from '@finance/application/service/GoalFigures';
import { GoalItemsGate } from '@finance/application/service/GoalItemsGate';
import { GoalStateService } from '@finance/application/service/GoalState';
import { InboxRateLimit } from '@finance/application/service/InboxRateLimit';
import { MaterializationGate } from '@finance/application/service/MaterializationGate';
import { AddFamilyToCategoryScopesUseCase } from '@finance/application/use-case/AddFamilyToCategoryScopesUseCase';
import { AddFamilyToTagScopesUseCase } from '@finance/application/use-case/AddFamilyToTagScopesUseCase';
import { AdjustAccountBalanceUseCase } from '@finance/application/use-case/AdjustAccountBalanceUseCase';
import { AdjustFinancingBalanceUseCase } from '@finance/application/use-case/AdjustFinancingBalanceUseCase';
import { AmortizeFinancingUseCase } from '@finance/application/use-case/AmortizeFinancingUseCase';
import { AssertGoalItemUseCase } from '@finance/application/use-case/AssertGoalItemUseCase';
import { AttachAccountBalancesUseCase } from '@finance/application/use-case/AttachAccountBalancesUseCase';
import { ChangeFinancingTermUseCase } from '@finance/application/use-case/ChangeFinancingTermUseCase';
import { CleanupInboxUseCase } from '@finance/application/use-case/CleanupInboxUseCase';
import { ComputeCardInvoicesUseCase } from '@finance/application/use-case/ComputeCardInvoicesUseCase';
import { ConfirmEstimatedAmountsUseCase } from '@finance/application/use-case/ConfirmEstimatedAmountsUseCase';
import { ConfirmManagedOccurrenceUseCase } from '@finance/application/use-case/ConfirmManagedOccurrenceUseCase';
import { ConfirmProjectedTransactionUseCase } from '@finance/application/use-case/ConfirmProjectedTransactionUseCase';
import { ConfirmTransactionAmountUseCase } from '@finance/application/use-case/ConfirmTransactionAmountUseCase';
import { CountExportTransactionsUseCase } from '@finance/application/use-case/CountExportTransactionsUseCase';
import { CountRoutineRowsUseCase } from '@finance/application/use-case/CountRoutineRowsUseCase';
import { CountTripRowsUseCase } from '@finance/application/use-case/CountTripRowsUseCase';
import { CreateAccountUseCase } from '@finance/application/use-case/CreateAccountUseCase';
import { CreateCardEarlyPaymentUseCase } from '@finance/application/use-case/CreateCardEarlyPaymentUseCase';
import { CreateCardRefundUseCase } from '@finance/application/use-case/CreateCardRefundUseCase';
import { CreateCategoryUseCase } from '@finance/application/use-case/CreateCategoryUseCase';
import { CreateCreditCardUseCase } from '@finance/application/use-case/CreateCreditCardUseCase';
import { CreateExternalInboxItemUseCase } from '@finance/application/use-case/CreateExternalInboxItemUseCase';
import { CreateFinancingUseCase } from '@finance/application/use-case/CreateFinancingUseCase';
import { CreateGoalUseCase } from '@finance/application/use-case/CreateGoalUseCase';
import { CreateInstallmentPlanUseCase } from '@finance/application/use-case/CreateInstallmentPlanUseCase';
import { CreateRecurrenceUseCase } from '@finance/application/use-case/CreateRecurrenceUseCase';
import { CreateSettlementRowUseCase } from '@finance/application/use-case/CreateSettlementRowUseCase';
import { CreateSplitUseCase } from '@finance/application/use-case/CreateSplitUseCase';
import { CreateTagUseCase } from '@finance/application/use-case/CreateTagUseCase';
import { CreateTransactionUseCase } from '@finance/application/use-case/CreateTransactionUseCase';
import { CreateTransferUseCase } from '@finance/application/use-case/CreateTransferUseCase';
import { DeleteAccountUseCase } from '@finance/application/use-case/DeleteAccountUseCase';
import { DeleteCardEarlyPaymentUseCase } from '@finance/application/use-case/DeleteCardEarlyPaymentUseCase';
import { DeleteCardRefundUseCase } from '@finance/application/use-case/DeleteCardRefundUseCase';
import { DeleteCategoryUseCase } from '@finance/application/use-case/DeleteCategoryUseCase';
import { DeleteCreditCardUseCase } from '@finance/application/use-case/DeleteCreditCardUseCase';
import { DeleteFinanceDataByOwnerUseCase } from '@finance/application/use-case/DeleteFinanceDataByOwnerUseCase';
import { DeleteFinancingEventUseCase } from '@finance/application/use-case/DeleteFinancingEventUseCase';
import { DeleteFinancingUseCase } from '@finance/application/use-case/DeleteFinancingUseCase';
import { DeleteGoalUseCase } from '@finance/application/use-case/DeleteGoalUseCase';
import { DeleteInstallmentPlanUseCase } from '@finance/application/use-case/DeleteInstallmentPlanUseCase';
import { DeleteManagedOccurrenceRowUseCase } from '@finance/application/use-case/DeleteManagedOccurrenceRowUseCase';
import { DeleteOccurrenceUseCase } from '@finance/application/use-case/DeleteOccurrenceUseCase';
import { DeleteRecurrenceUseCase } from '@finance/application/use-case/DeleteRecurrenceUseCase';
import { DeleteSettlementRowUseCase } from '@finance/application/use-case/DeleteSettlementRowUseCase';
import { DeleteSplitUseCase } from '@finance/application/use-case/DeleteSplitUseCase';
import { DeleteTagUseCase } from '@finance/application/use-case/DeleteTagUseCase';
import { DeleteTransactionUseCase } from '@finance/application/use-case/DeleteTransactionUseCase';
import { DeleteTransferUseCase } from '@finance/application/use-case/DeleteTransferUseCase';
import { DetachCategoryCreatorFromFamilyUseCase } from '@finance/application/use-case/DetachCategoryCreatorFromFamilyUseCase';
import { DetachTagCreatorFromFamilyUseCase } from '@finance/application/use-case/DetachTagCreatorFromFamilyUseCase';
import { DiscardInboxItemUseCase } from '@finance/application/use-case/DiscardInboxItemUseCase';
import { EndManagedRecurrencesUseCase } from '@finance/application/use-case/EndManagedRecurrencesUseCase';
import { EndRecurrencesBySourceUseCase } from '@finance/application/use-case/EndRecurrencesBySourceUseCase';
import { EnsureTransactionConsistencyUseCase } from '@finance/application/use-case/EnsureTransactionConsistencyUseCase';
import { ExpandCategoryIdsUseCase } from '@finance/application/use-case/ExpandCategoryIdsUseCase';
import { ExportTransactionsUseCase } from '@finance/application/use-case/ExportTransactionsUseCase';
import { FindBookingLinkCandidatesUseCase } from '@finance/application/use-case/FindBookingLinkCandidatesUseCase';
import { FindBookingPaymentRowsUseCase } from '@finance/application/use-case/FindBookingPaymentRowsUseCase';
import { FindEstimatedInvoiceNoticesUseCase } from '@finance/application/use-case/FindEstimatedInvoiceNoticesUseCase';
import { FindInvoicesInRangeUseCase } from '@finance/application/use-case/FindInvoicesInRangeUseCase';
import { FindManagedRecurrencesByTasksUseCase } from '@finance/application/use-case/FindManagedRecurrencesByTasksUseCase';
import { FindReinvestmentSettingsUseCase } from '@finance/application/use-case/FindReinvestmentSettingsUseCase';
import { FindRoutineLinkCandidatesUseCase } from '@finance/application/use-case/FindRoutineLinkCandidatesUseCase';
import { FindRoutineRowsUseCase } from '@finance/application/use-case/FindRoutineRowsUseCase';
import { FindSettlementLinkCandidatesUseCase } from '@finance/application/use-case/FindSettlementLinkCandidatesUseCase';
import { FindSettlementRowsUseCase } from '@finance/application/use-case/FindSettlementRowsUseCase';
import { FindTransactionFinancingUseCase } from '@finance/application/use-case/FindTransactionFinancingUseCase';
import { FindTripLinkCandidatesUseCase } from '@finance/application/use-case/FindTripLinkCandidatesUseCase';
import { FindTripRowsUseCase } from '@finance/application/use-case/FindTripRowsUseCase';
import { FindTripUnpaidRowsUseCase } from '@finance/application/use-case/FindTripUnpaidRowsUseCase';
import { FreezeGoalMonthsUseCase } from '@finance/application/use-case/FreezeGoalMonthsUseCase';
import { GetAccountFavoriteUseCase } from '@finance/application/use-case/GetAccountFavoriteUseCase';
import { GetAccountsByIdsUseCase } from '@finance/application/use-case/GetAccountsByIdsUseCase';
import { GetAccountsSavingsValuesUseCase } from '@finance/application/use-case/GetAccountsSavingsValuesUseCase';
import { GetAccountsUseCase } from '@finance/application/use-case/GetAccountsUseCase';
import { GetAllowedBudgetCategoriesUseCase } from '@finance/application/use-case/GetAllowedBudgetCategoriesUseCase';
import { GetBalanceSeriesUseCase } from '@finance/application/use-case/GetBalanceSeriesUseCase';
import { GetCategoriesUseCase } from '@finance/application/use-case/GetCategoriesUseCase';
import { GetCategoryAncestorsUseCase } from '@finance/application/use-case/GetCategoryAncestorsUseCase';
import { GetCategoryArchiveBlockersUseCase } from '@finance/application/use-case/GetCategoryArchiveBlockersUseCase';
import { GetCategoryIconsUseCase } from '@finance/application/use-case/GetCategoryIconsUseCase';
import { GetCreditCardByIdUseCase } from '@finance/application/use-case/GetCreditCardByIdUseCase';
import { GetCreditCardsOverviewUseCase } from '@finance/application/use-case/GetCreditCardsOverviewUseCase';
import { GetCreditCardsUseCase } from '@finance/application/use-case/GetCreditCardsUseCase';
import { GetDailyBalancesUseCase } from '@finance/application/use-case/GetDailyBalancesUseCase';
import { GetDashboardRowsUseCase } from '@finance/application/use-case/GetDashboardRowsUseCase';
import { GetDashboardSummaryUseCase } from '@finance/application/use-case/GetDashboardSummaryUseCase';
import { GetDescriptionDictionaryUseCase } from '@finance/application/use-case/GetDescriptionDictionaryUseCase';
import { GetFamilyArchiveBlockersUseCase } from '@finance/application/use-case/GetFamilyArchiveBlockersUseCase';
import { GetFinanceTotalsUseCase } from '@finance/application/use-case/GetFinanceTotalsUseCase';
import { GetFinancingHistoryUseCase } from '@finance/application/use-case/GetFinancingHistoryUseCase';
import { GetFinancingItemPanelsUseCase } from '@finance/application/use-case/GetFinancingItemPanelsUseCase';
import { GetFinancingLookupsUseCase } from '@finance/application/use-case/GetFinancingLookupsUseCase';
import { GetFinancingsUseCase } from '@finance/application/use-case/GetFinancingsUseCase';
import { GetFinancingUseCase } from '@finance/application/use-case/GetFinancingUseCase';
import { GetGoalItemPanelsUseCase } from '@finance/application/use-case/GetGoalItemPanelsUseCase';
import { GetGoalsUseCase } from '@finance/application/use-case/GetGoalsUseCase';
import { GetGoalUseCase } from '@finance/application/use-case/GetGoalUseCase';
import { GetInboxCountUseCase } from '@finance/application/use-case/GetInboxCountUseCase';
import { GetInboxItemsUseCase } from '@finance/application/use-case/GetInboxItemsUseCase';
import { GetInboxProjectionUseCase } from '@finance/application/use-case/GetInboxProjectionUseCase';
import { GetInboxVersionsUseCase } from '@finance/application/use-case/GetInboxVersionsUseCase';
import { GetInstallmentPlanUseCase } from '@finance/application/use-case/GetInstallmentPlanUseCase';
import { GetInvoicesForListUseCase } from '@finance/application/use-case/GetInvoicesForListUseCase';
import { GetInvoiceUseCase } from '@finance/application/use-case/GetInvoiceUseCase';
import { GetMonthSummaryUseCase } from '@finance/application/use-case/GetMonthSummaryUseCase';
import { GetOwnerDataVersionsUseCase } from '@finance/application/use-case/GetOwnerDataVersionsUseCase';
import { GetPopularTripCategoriesUseCase } from '@finance/application/use-case/GetPopularTripCategoriesUseCase';
import { GetPrepaymentPreviewUseCase } from '@finance/application/use-case/GetPrepaymentPreviewUseCase';
import { GetProjectionsUseCase } from '@finance/application/use-case/GetProjectionsUseCase';
import { GetRecurrencesUseCase } from '@finance/application/use-case/GetRecurrencesUseCase';
import { GetRecurrenceUseCase } from '@finance/application/use-case/GetRecurrenceUseCase';
import { GetReinvestmentSettingsUseCase } from '@finance/application/use-case/GetReinvestmentSettingsUseCase';
import { GetRoutineExpenseTotalsUseCase } from '@finance/application/use-case/GetRoutineExpenseTotalsUseCase';
import { GetSplitLookupsUseCase } from '@finance/application/use-case/GetSplitLookupsUseCase';
import { GetSplitUseCase } from '@finance/application/use-case/GetSplitUseCase';
import { GetTagsUseCase } from '@finance/application/use-case/GetTagsUseCase';
import { GetTransactionByIdUseCase } from '@finance/application/use-case/GetTransactionByIdUseCase';
import { GetTransactionsUseCase } from '@finance/application/use-case/GetTransactionsUseCase';
import { GetTransferLookupsUseCase } from '@finance/application/use-case/GetTransferLookupsUseCase';
import { GetTransferSeriesUseCase } from '@finance/application/use-case/GetTransferSeriesUseCase';
import { GetTransferUseCase } from '@finance/application/use-case/GetTransferUseCase';
import { GetTripBudgetRowsUseCase } from '@finance/application/use-case/GetTripBudgetRowsUseCase';
import { GetTripEstimatedGroupsUseCase } from '@finance/application/use-case/GetTripEstimatedGroupsUseCase';
import { GetTripIofPaidUseCase } from '@finance/application/use-case/GetTripIofPaidUseCase';
import { GetTripPaidExpenseUseCase } from '@finance/application/use-case/GetTripPaidExpenseUseCase';
import { GetTripPurchasesUseCase } from '@finance/application/use-case/GetTripPurchasesUseCase';
import { GetTripsDetailRowsUseCase } from '@finance/application/use-case/GetTripsDetailRowsUseCase';
import { GetTripShareTargetsUseCase } from '@finance/application/use-case/GetTripShareTargetsUseCase';
import { GetUpcomingInboxItemsUseCase } from '@finance/application/use-case/GetUpcomingInboxItemsUseCase';
import { GetUpcomingItemsUseCase } from '@finance/application/use-case/GetUpcomingItemsUseCase';
import { HasFinanceDataByOwnerUseCase } from '@finance/application/use-case/HasFinanceDataByOwnerUseCase';
import { ImportTransactionsUseCase } from '@finance/application/use-case/ImportTransactionsUseCase';
import { LinkRowsToBookingUseCase } from '@finance/application/use-case/LinkRowsToBookingUseCase';
import { LinkRowsToRoutineUseCase } from '@finance/application/use-case/LinkRowsToRoutineUseCase';
import { LinkRowsToTripUseCase } from '@finance/application/use-case/LinkRowsToTripUseCase';
import { LinkSettlementRowUseCase } from '@finance/application/use-case/LinkSettlementRowUseCase';
import { LoadFilterCategoriesUseCase } from '@finance/application/use-case/LoadFilterCategoriesUseCase';
import { MaterializeFinancingItemsUseCase } from '@finance/application/use-case/MaterializeFinancingItemsUseCase';
import { MaterializeGoalItemsUseCase } from '@finance/application/use-case/MaterializeGoalItemsUseCase';
import { MaterializeOccurrenceUseCase } from '@finance/application/use-case/MaterializeOccurrenceUseCase';
import { MaterializeRecurrencesUseCase } from '@finance/application/use-case/MaterializeRecurrencesUseCase';
import { PayInvoiceUseCase } from '@finance/application/use-case/PayInvoiceUseCase';
import { PrepayInstallmentPlanUseCase } from '@finance/application/use-case/PrepayInstallmentPlanUseCase';
import { PreviewFinancingUseCase } from '@finance/application/use-case/PreviewFinancingUseCase';
import { PreviewGoalUseCase } from '@finance/application/use-case/PreviewGoalUseCase';
import { ReleaseSettlementRowUseCase } from '@finance/application/use-case/ReleaseSettlementRowUseCase';
import { RemoveFamilyAccountFavoritesUseCase } from '@finance/application/use-case/RemoveFamilyAccountFavoritesUseCase';
import { RemoveFamilyFromCategoryScopesUseCase } from '@finance/application/use-case/RemoveFamilyFromCategoryScopesUseCase';
import { RemoveFamilyFromTagScopesUseCase } from '@finance/application/use-case/RemoveFamilyFromTagScopesUseCase';
import { ResolveCardRowsPaidUseCase } from '@finance/application/use-case/ResolveCardRowsPaidUseCase';
import { ResolveRefundLinkUseCase } from '@finance/application/use-case/ResolveRefundLinkUseCase';
import { ResolveSearchCategoryIdsUseCase } from '@finance/application/use-case/ResolveSearchCategoryIdsUseCase';
import { RestoreInboxItemUseCase } from '@finance/application/use-case/RestoreInboxItemUseCase';
import { SaveManagedRecurrenceUseCase } from '@finance/application/use-case/SaveManagedRecurrenceUseCase';
import { SetReinvestmentSettingsUseCase } from '@finance/application/use-case/SetReinvestmentSettingsUseCase';
import { SimulateFinancingUseCase } from '@finance/application/use-case/SimulateFinancingUseCase';
import { SkipGoalMonthUseCase } from '@finance/application/use-case/SkipGoalMonthUseCase';
import { SplitRecurrenceUseCase } from '@finance/application/use-case/SplitRecurrenceUseCase';
import { SyncFinancingItemsUseCase } from '@finance/application/use-case/SyncFinancingItemsUseCase';
import { SyncGoalItemsUseCase } from '@finance/application/use-case/SyncGoalItemsUseCase';
import { SyncManagedRecurrenceUseCase } from '@finance/application/use-case/SyncManagedRecurrenceUseCase';
import { SyncReinvestmentUseCase } from '@finance/application/use-case/SyncReinvestmentUseCase';
import { UndoInstallmentPrepaymentUseCase } from '@finance/application/use-case/UndoInstallmentPrepaymentUseCase';
import { UndoInvoicePaymentUseCase } from '@finance/application/use-case/UndoInvoicePaymentUseCase';
import { UnlinkRowsFromBookingUseCase } from '@finance/application/use-case/UnlinkRowsFromBookingUseCase';
import { UnlinkRowsFromRoutineUseCase } from '@finance/application/use-case/UnlinkRowsFromRoutineUseCase';
import { UnlinkRowsFromTripUseCase } from '@finance/application/use-case/UnlinkRowsFromTripUseCase';
import { UnlinkTransactionFromFinancingUseCase } from '@finance/application/use-case/UnlinkTransactionFromFinancingUseCase';
import { UnlinkUserRowsFromFamilyRoutinesUseCase } from '@finance/application/use-case/UnlinkUserRowsFromFamilyRoutinesUseCase';
import { UnlinkUserRowsFromFamilyTripsUseCase } from '@finance/application/use-case/UnlinkUserRowsFromFamilyTripsUseCase';
import { UpdateAccountUseCase } from '@finance/application/use-case/UpdateAccountUseCase';
import { UpdateCardEarlyPaymentUseCase } from '@finance/application/use-case/UpdateCardEarlyPaymentUseCase';
import { UpdateCardRefundUseCase } from '@finance/application/use-case/UpdateCardRefundUseCase';
import { UpdateCategorySubtreeAppearanceUseCase } from '@finance/application/use-case/UpdateCategorySubtreeAppearanceUseCase';
import { UpdateCategoryUseCase } from '@finance/application/use-case/UpdateCategoryUseCase';
import { UpdateCreditCardUseCase } from '@finance/application/use-case/UpdateCreditCardUseCase';
import { UpdateFinancingUseCase } from '@finance/application/use-case/UpdateFinancingUseCase';
import { UpdateGoalUseCase } from '@finance/application/use-case/UpdateGoalUseCase';
import { UpdateInstallmentPlanUseCase } from '@finance/application/use-case/UpdateInstallmentPlanUseCase';
import { UpdateRecurrenceUseCase } from '@finance/application/use-case/UpdateRecurrenceUseCase';
import { UpdateRoutineRowsTaskUseCase } from '@finance/application/use-case/UpdateRoutineRowsTaskUseCase';
import { UpdateSettlementRowUseCase } from '@finance/application/use-case/UpdateSettlementRowUseCase';
import { UpdateSplitUseCase } from '@finance/application/use-case/UpdateSplitUseCase';
import { UpdateTagUseCase } from '@finance/application/use-case/UpdateTagUseCase';
import { UpdateTransactionUseCase } from '@finance/application/use-case/UpdateTransactionUseCase';
import { UpdateTransferUseCase } from '@finance/application/use-case/UpdateTransferUseCase';
import { FinanceAccountDatasource } from '@finance/data/datasource/FinanceAccountDatasource';
import { FinanceAccountFavoriteDatasource } from '@finance/data/datasource/FinanceAccountFavoriteDatasource';
import { FinanceCardCreditDatasource } from '@finance/data/datasource/FinanceCardCreditDatasource';
import { FinanceCategoryDatasource } from '@finance/data/datasource/FinanceCategoryDatasource';
import { FinanceCategoryIconDatasource } from '@finance/data/datasource/FinanceCategoryIconDatasource';
import { FinanceCreditCardDatasource } from '@finance/data/datasource/FinanceCreditCardDatasource';
import { FinanceFinancingDatasource } from '@finance/data/datasource/FinanceFinancingDatasource';
import { FinanceGoalDatasource } from '@finance/data/datasource/FinanceGoalDatasource';
import { FinanceInboxDatasource } from '@finance/data/datasource/FinanceInboxDatasource';
import { FinanceInboxVersionDatasource } from '@finance/data/datasource/FinanceInboxVersionDatasource';
import { FinanceInstallmentPlanDatasource } from '@finance/data/datasource/FinanceInstallmentPlanDatasource';
import { FinanceInvoicePaymentDatasource } from '@finance/data/datasource/FinanceInvoicePaymentDatasource';
import { FinanceOwnerDataDatasource } from '@finance/data/datasource/FinanceOwnerDataDatasource';
import { FinanceOwnerVersionDatasource } from '@finance/data/datasource/FinanceOwnerVersionDatasource';
import { FinancePrepaymentDatasource } from '@finance/data/datasource/FinancePrepaymentDatasource';
import { FinanceRecurrenceDatasource } from '@finance/data/datasource/FinanceRecurrenceDatasource';
import { FinanceRoutineDatasource } from '@finance/data/datasource/FinanceRoutineDatasource';
import { FinanceRoutineExpenseDatasource } from '@finance/data/datasource/FinanceRoutineExpenseDatasource';
import { FinanceSettlementDatasource } from '@finance/data/datasource/FinanceSettlementDatasource';
import { FinanceSplitDatasource } from '@finance/data/datasource/FinanceSplitDatasource';
import { FinanceTagDatasource } from '@finance/data/datasource/FinanceTagDatasource';
import { FinanceTransactionDatasource } from '@finance/data/datasource/FinanceTransactionDatasource';
import { FinanceTransferDatasource } from '@finance/data/datasource/FinanceTransferDatasource';
import { FinanceTripDatasource } from '@finance/data/datasource/FinanceTripDatasource';
import { ReinvestmentSettingsDatasource } from '@finance/data/datasource/ReinvestmentSettingsDatasource';
import { FinanceAccountFavoriteRepository } from '@finance/data/repository/FinanceAccountFavoriteRepository';
import { FinanceAccountRepository } from '@finance/data/repository/FinanceAccountRepository';
import { FinanceCardCreditRepository } from '@finance/data/repository/FinanceCardCreditRepository';
import { FinanceCategoryIconRepository } from '@finance/data/repository/FinanceCategoryIconRepository';
import { FinanceCategoryRepository } from '@finance/data/repository/FinanceCategoryRepository';
import { FinanceCreditCardRepository } from '@finance/data/repository/FinanceCreditCardRepository';
import { FinanceFinancingRepository } from '@finance/data/repository/FinanceFinancingRepository';
import { FinanceGoalRepository } from '@finance/data/repository/FinanceGoalRepository';
import { FinanceInboxRepository } from '@finance/data/repository/FinanceInboxRepository';
import { FinanceInboxVersionRepository } from '@finance/data/repository/FinanceInboxVersionRepository';
import { FinanceInstallmentPlanRepository } from '@finance/data/repository/FinanceInstallmentPlanRepository';
import { FinanceInvoicePaymentRepository } from '@finance/data/repository/FinanceInvoicePaymentRepository';
import { FinanceOwnerDataRepository } from '@finance/data/repository/FinanceOwnerDataRepository';
import { FinanceOwnerVersionRepository } from '@finance/data/repository/FinanceOwnerVersionRepository';
import { FinancePrepaymentRepository } from '@finance/data/repository/FinancePrepaymentRepository';
import { FinanceRecurrenceRepository } from '@finance/data/repository/FinanceRecurrenceRepository';
import { FinanceRoutineRepository } from '@finance/data/repository/FinanceRoutineRepository';
import { FinanceSettlementRepository } from '@finance/data/repository/FinanceSettlementRepository';
import { FinanceSplitRepository } from '@finance/data/repository/FinanceSplitRepository';
import { FinanceTagRepository } from '@finance/data/repository/FinanceTagRepository';
import { FinanceTransactionRepository } from '@finance/data/repository/FinanceTransactionRepository';
import { FinanceTransferRepository } from '@finance/data/repository/FinanceTransferRepository';
import { FinanceTripClosingRepository } from '@finance/data/repository/FinanceTripClosingRepository';
import { FinanceTripRepository } from '@finance/data/repository/FinanceTripRepository';
import { ReinvestmentSettingsRepository } from '@finance/data/repository/ReinvestmentSettingsRepository';

const useCases = [
  // Spec 188: the series a routine task drives (saved, ended, synced, confirmed by a DONE mark, undone).
  ConfirmManagedOccurrenceUseCase,
  DeleteManagedOccurrenceRowUseCase,
  EndManagedRecurrencesUseCase,
  FindManagedRecurrencesByTasksUseCase,
  SaveManagedRecurrenceUseCase,
  SyncManagedRecurrenceUseCase,
  EndRecurrencesBySourceUseCase,
  DeleteOccurrenceUseCase,
  DeleteRecurrenceUseCase,
  MaterializeOccurrenceUseCase,
  SplitRecurrenceUseCase,
  UpdateRecurrenceUseCase,
  GetProjectionsUseCase,
  GetRecurrencesUseCase,
  GetRecurrenceUseCase,
  CreateRecurrenceUseCase,
  MaterializeRecurrencesUseCase,
  CreateCardEarlyPaymentUseCase,
  CreateCardRefundUseCase,
  DeleteCardEarlyPaymentUseCase,
  DeleteCardRefundUseCase,
  ResolveRefundLinkUseCase,
  UpdateCardEarlyPaymentUseCase,
  UpdateCardRefundUseCase,
  CreateInstallmentPlanUseCase,
  DeleteInstallmentPlanUseCase,
  GetInstallmentPlanUseCase,
  UpdateInstallmentPlanUseCase,
  AddFamilyToCategoryScopesUseCase,
  AdjustAccountBalanceUseCase,
  AttachAccountBalancesUseCase,
  ComputeCardInvoicesUseCase,
  ConfirmProjectedTransactionUseCase,
  ConfirmEstimatedAmountsUseCase,
  ConfirmTransactionAmountUseCase,
  FindEstimatedInvoiceNoticesUseCase,
  FindTripUnpaidRowsUseCase,
  GetTripEstimatedGroupsUseCase,
  GetTripIofPaidUseCase,
  CreateAccountUseCase,
  CreateCategoryUseCase,
  CreateCreditCardUseCase,
  CreateTransactionUseCase,
  DeleteAccountUseCase,
  DeleteCategoryUseCase,
  DeleteCreditCardUseCase,
  DeleteFinanceDataByOwnerUseCase,
  DeleteTransactionUseCase,
  DetachCategoryCreatorFromFamilyUseCase,
  EnsureTransactionConsistencyUseCase,
  GetAccountFavoriteUseCase,
  GetAccountsUseCase,
  GetCategoriesUseCase,
  ExpandCategoryIdsUseCase,
  LoadFilterCategoriesUseCase,
  ResolveSearchCategoryIdsUseCase,
  FindInvoicesInRangeUseCase,
  GetCategoryArchiveBlockersUseCase,
  GetCategoryIconsUseCase,
  GetFamilyArchiveBlockersUseCase,
  GetAccountsByIdsUseCase,
  GetCreditCardByIdUseCase,
  GetBalanceSeriesUseCase,
  GetDailyBalancesUseCase,
  GetMonthSummaryUseCase,
  GetUpcomingItemsUseCase,
  GetDashboardRowsUseCase,
  GetDashboardSummaryUseCase,
  GetFinanceTotalsUseCase,
  GetCreditCardsOverviewUseCase,
  GetCreditCardsUseCase,
  GetInvoicesForListUseCase,
  GetInvoiceUseCase,
  GetPrepaymentPreviewUseCase,
  CountExportTransactionsUseCase,
  ExportTransactionsUseCase,
  GetTransactionByIdUseCase,
  GetTransactionsUseCase,
  ImportTransactionsUseCase,
  GetOwnerDataVersionsUseCase,
  HasFinanceDataByOwnerUseCase,
  PayInvoiceUseCase,
  PrepayInstallmentPlanUseCase,
  RemoveFamilyAccountFavoritesUseCase,
  RemoveFamilyFromCategoryScopesUseCase,
  ResolveCardRowsPaidUseCase,
  UndoInstallmentPrepaymentUseCase,
  UndoInvoicePaymentUseCase,
  CreateSplitUseCase,
  CreateTransferUseCase,
  DeleteSplitUseCase,
  DeleteTransferUseCase,
  GetDescriptionDictionaryUseCase,
  GetSplitLookupsUseCase,
  GetSplitUseCase,
  GetTransferLookupsUseCase,
  GetTransferUseCase,
  UpdateSplitUseCase,
  UpdateTransferUseCase,
  UpdateAccountUseCase,
  UpdateCategorySubtreeAppearanceUseCase,
  UpdateCategoryUseCase,
  UpdateCreditCardUseCase,
  UpdateTransactionUseCase,
  AddFamilyToTagScopesUseCase,
  CreateTagUseCase,
  DeleteTagUseCase,
  DetachTagCreatorFromFamilyUseCase,
  GetTagsUseCase,
  RemoveFamilyFromTagScopesUseCase,
  UpdateTagUseCase,
  LinkRowsToTripUseCase,
  LinkRowsToRoutineUseCase,
  UnlinkRowsFromRoutineUseCase,
  UpdateRoutineRowsTaskUseCase,
  FindRoutineLinkCandidatesUseCase,
  FindRoutineRowsUseCase,
  GetRoutineExpenseTotalsUseCase,
  CountRoutineRowsUseCase,
  UnlinkUserRowsFromFamilyRoutinesUseCase,
  LinkRowsToBookingUseCase,
  UnlinkRowsFromBookingUseCase,
  FindBookingPaymentRowsUseCase,
  FindBookingLinkCandidatesUseCase,
  UnlinkRowsFromTripUseCase,
  FindTripRowsUseCase,
  FindTripLinkCandidatesUseCase,
  UnlinkUserRowsFromFamilyTripsUseCase,
  CountTripRowsUseCase,
  GetAllowedBudgetCategoriesUseCase,
  GetCategoryAncestorsUseCase,
  GetPopularTripCategoriesUseCase,
  GetTripBudgetRowsUseCase,
  GetTripPaidExpenseUseCase,
  GetTripPurchasesUseCase,
  GetAccountsSavingsValuesUseCase,
  GetTransferSeriesUseCase,
  GetTripShareTargetsUseCase,
  GetTripsDetailRowsUseCase,
  CreateSettlementRowUseCase,
  LinkSettlementRowUseCase,
  UpdateSettlementRowUseCase,
  ReleaseSettlementRowUseCase,
  DeleteSettlementRowUseCase,
  FindSettlementLinkCandidatesUseCase,
  FindSettlementRowsUseCase,
  GetInboxItemsUseCase,
  GetInboxProjectionUseCase,
  GetInboxCountUseCase,
  DiscardInboxItemUseCase,
  RestoreInboxItemUseCase,
  CleanupInboxUseCase,
  CreateExternalInboxItemUseCase,
  GetInboxVersionsUseCase,
  GetUpcomingInboxItemsUseCase,
  FindReinvestmentSettingsUseCase,
  GetReinvestmentSettingsUseCase,
  SetReinvestmentSettingsUseCase,
  SyncReinvestmentUseCase,
  AdjustFinancingBalanceUseCase,
  AmortizeFinancingUseCase,
  ChangeFinancingTermUseCase,
  CreateFinancingUseCase,
  DeleteFinancingUseCase,
  DeleteFinancingEventUseCase,
  GetFinancingUseCase,
  GetFinancingHistoryUseCase,
  GetFinancingsUseCase,
  MaterializeFinancingItemsUseCase,
  PreviewFinancingUseCase,
  SimulateFinancingUseCase,
  SyncFinancingItemsUseCase,
  UpdateFinancingUseCase,
  GetFinancingLookupsUseCase,
  GetFinancingItemPanelsUseCase,
  UnlinkTransactionFromFinancingUseCase,
  FindTransactionFinancingUseCase,
  AssertGoalItemUseCase,
  CreateGoalUseCase,
  DeleteGoalUseCase,
  FreezeGoalMonthsUseCase,
  GetGoalItemPanelsUseCase,
  GetGoalUseCase,
  GetGoalsUseCase,
  MaterializeGoalItemsUseCase,
  PreviewGoalUseCase,
  SkipGoalMonthUseCase,
  SyncGoalItemsUseCase,
  UpdateGoalUseCase,
];

@Module({
  exports: [...useCases, FinancingStateService, GoalItemsGate],
  providers: [
    ...useCases,
    FinancingStateService,
    GoalFiguresService,
    GoalItemsGate,
    GoalStateService,
    InboxRateLimit,
    MaterializationGate,
    { provide: 'IFinanceAccountFavoriteDatasource', useClass: FinanceAccountFavoriteDatasource },
    { provide: 'IFinanceAccountFavoriteRepository', useClass: FinanceAccountFavoriteRepository },
    { provide: 'IFinanceAccountRepository', useClass: FinanceAccountRepository },
    { provide: 'IFinanceAccountDatasource', useClass: FinanceAccountDatasource },
    { provide: 'IFinanceCardCreditRepository', useClass: FinanceCardCreditRepository },
    { provide: 'IFinanceCardCreditDatasource', useClass: FinanceCardCreditDatasource },
    { provide: 'IFinanceCategoryRepository', useClass: FinanceCategoryRepository },
    { provide: 'IFinanceCategoryDatasource', useClass: FinanceCategoryDatasource },
    { provide: 'IFinanceCategoryIconDatasource', useClass: FinanceCategoryIconDatasource },
    { provide: 'IFinanceCategoryIconRepository', useClass: FinanceCategoryIconRepository },
    { provide: 'IFinanceCreditCardRepository', useClass: FinanceCreditCardRepository },
    { provide: 'IFinanceCreditCardDatasource', useClass: FinanceCreditCardDatasource },
    { provide: 'IFinanceFinancingRepository', useClass: FinanceFinancingRepository },
    { provide: 'IFinanceFinancingDatasource', useClass: FinanceFinancingDatasource },
    { provide: 'IFinanceGoalRepository', useClass: FinanceGoalRepository },
    { provide: 'IFinanceGoalDatasource', useClass: FinanceGoalDatasource },
    { provide: 'IFinanceInboxRepository', useClass: FinanceInboxRepository },
    { provide: 'IFinanceInboxDatasource', useClass: FinanceInboxDatasource },
    { provide: 'IFinanceInboxVersionDatasource', useClass: FinanceInboxVersionDatasource },
    { provide: 'IInboxVersionRepository', useClass: FinanceInboxVersionRepository },
    { provide: 'IFinanceInstallmentPlanRepository', useClass: FinanceInstallmentPlanRepository },
    { provide: 'IFinanceInstallmentPlanDatasource', useClass: FinanceInstallmentPlanDatasource },
    { provide: 'IFinanceInvoicePaymentRepository', useClass: FinanceInvoicePaymentRepository },
    { provide: 'IFinanceInvoicePaymentDatasource', useClass: FinanceInvoicePaymentDatasource },
    { provide: 'IFinanceOwnerDataRepository', useClass: FinanceOwnerDataRepository },
    { provide: 'IFinanceOwnerDataDatasource', useClass: FinanceOwnerDataDatasource },
    { provide: 'IFinanceOwnerVersionRepository', useClass: FinanceOwnerVersionRepository },
    { provide: 'IFinanceOwnerVersionDatasource', useClass: FinanceOwnerVersionDatasource },
    { provide: 'IFinancePrepaymentRepository', useClass: FinancePrepaymentRepository },
    { provide: 'IFinancePrepaymentDatasource', useClass: FinancePrepaymentDatasource },
    { provide: 'IReinvestmentSettingsRepository', useClass: ReinvestmentSettingsRepository },
    { provide: 'IReinvestmentSettingsDatasource', useClass: ReinvestmentSettingsDatasource },
    { provide: 'IFinanceRecurrenceRepository', useClass: FinanceRecurrenceRepository },
    { provide: 'IFinanceRecurrenceDatasource', useClass: FinanceRecurrenceDatasource },
    { provide: 'IFinanceTagRepository', useClass: FinanceTagRepository },
    { provide: 'IFinanceTagDatasource', useClass: FinanceTagDatasource },
    { provide: 'IFinanceTransactionRepository', useClass: FinanceTransactionRepository },
    { provide: 'IFinanceTransactionDatasource', useClass: FinanceTransactionDatasource },
    { provide: 'IFinanceSplitRepository', useClass: FinanceSplitRepository },
    { provide: 'IFinanceSplitDatasource', useClass: FinanceSplitDatasource },
    { provide: 'IFinanceSettlementRepository', useClass: FinanceSettlementRepository },
    { provide: 'IFinanceSettlementDatasource', useClass: FinanceSettlementDatasource },
    { provide: 'IFinanceTripRepository', useClass: FinanceTripRepository },
    { provide: 'IFinanceRoutineRepository', useClass: FinanceRoutineRepository },
    { provide: 'IFinanceRoutineDatasource', useClass: FinanceRoutineDatasource },
    { provide: 'IFinanceRoutineExpenseDatasource', useClass: FinanceRoutineExpenseDatasource },
    { provide: 'IFinanceTripClosingRepository', useClass: FinanceTripClosingRepository },
    { provide: 'IFinanceTripDatasource', useClass: FinanceTripDatasource },
    { provide: 'IFinanceTransferRepository', useClass: FinanceTransferRepository },
    { provide: 'IFinanceTransferDatasource', useClass: FinanceTransferDatasource },
  ],
})
export class FinanceModule {}
