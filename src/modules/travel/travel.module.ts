import { Module } from '@nestjs/common';

import { ApplyChecklistTemplatesUseCase } from '@travel/application/use-case/ApplyChecklistTemplatesUseCase';
import { ApplyDefaultTripShareUseCase } from '@travel/application/use-case/ApplyDefaultTripShareUseCase';
import { ApplyPackingTemplatesUseCase } from '@travel/application/use-case/ApplyPackingTemplatesUseCase';
import { AssertBookingLinkableUseCase } from '@travel/application/use-case/AssertBookingLinkableUseCase';
import { AssertTripLinkableUseCase } from '@travel/application/use-case/AssertTripLinkableUseCase';
import { AssertTripWalletWritableUseCase } from '@travel/application/use-case/AssertTripWalletWritableUseCase';
import { BuildBookingCalendarUseCase } from '@travel/application/use-case/BuildBookingCalendarUseCase';
import { BuildTripCalendarUseCase } from '@travel/application/use-case/BuildTripCalendarUseCase';
import { BulkTripSharesUseCase } from '@travel/application/use-case/BulkTripSharesUseCase';
import { CheckTripBudgetNoticesUseCase } from '@travel/application/use-case/CheckTripBudgetNoticesUseCase';
import { CleanupTripWeatherUseCase } from '@travel/application/use-case/CleanupTripWeatherUseCase';
import { ClearChecklistItemDoneUseCase } from '@travel/application/use-case/ClearChecklistItemDoneUseCase';
import { ClearPackingItemPackedUseCase } from '@travel/application/use-case/ClearPackingItemPackedUseCase';
import { ClearPlaceVisitedUseCase } from '@travel/application/use-case/ClearPlaceVisitedUseCase';
import { ClearTripSavingsTransferUseCase } from '@travel/application/use-case/ClearTripSavingsTransferUseCase';
import { CommitBookingAttachmentUseCase } from '@travel/application/use-case/CommitBookingAttachmentUseCase';
import { CompareTripsUseCase } from '@travel/application/use-case/CompareTripsUseCase';
import { ConvertMemberTravelersToGuestsUseCase } from '@travel/application/use-case/ConvertMemberTravelersToGuestsUseCase';
import { CountBookingAttachmentsUseCase } from '@travel/application/use-case/CountBookingAttachmentsUseCase';
import { CreateChecklistItemsUseCase } from '@travel/application/use-case/CreateChecklistItemsUseCase';
import { CreateChecklistTemplateUseCase } from '@travel/application/use-case/CreateChecklistTemplateUseCase';
import { CreateGuestExpenseUseCase } from '@travel/application/use-case/CreateGuestExpenseUseCase';
import { CreateItineraryItemUseCase } from '@travel/application/use-case/CreateItineraryItemUseCase';
import { CreatePackingItemsUseCase } from '@travel/application/use-case/CreatePackingItemsUseCase';
import { CreatePackingTemplateUseCase } from '@travel/application/use-case/CreatePackingTemplateUseCase';
import { CreatePlaceCategoryUseCase } from '@travel/application/use-case/CreatePlaceCategoryUseCase';
import { CreateTripBookingUseCase } from '@travel/application/use-case/CreateTripBookingUseCase';
import { CreateTripCalendarFeedUseCase } from '@travel/application/use-case/CreateTripCalendarFeedUseCase';
import { CreateTripPlaceUseCase } from '@travel/application/use-case/CreateTripPlaceUseCase';
import { CreateTripSettlementUseCase } from '@travel/application/use-case/CreateTripSettlementUseCase';
import { CreateTripUseCase } from '@travel/application/use-case/CreateTripUseCase';
import { DeleteBookingAttachmentUseCase } from '@travel/application/use-case/DeleteBookingAttachmentUseCase';
import { DeleteChecklistItemUseCase } from '@travel/application/use-case/DeleteChecklistItemUseCase';
import { DeleteChecklistTemplatesByOwnerUseCase } from '@travel/application/use-case/DeleteChecklistTemplatesByOwnerUseCase';
import { DeleteChecklistTemplateUseCase } from '@travel/application/use-case/DeleteChecklistTemplateUseCase';
import { DeleteGuestExpenseUseCase } from '@travel/application/use-case/DeleteGuestExpenseUseCase';
import { DeleteItineraryItemUseCase } from '@travel/application/use-case/DeleteItineraryItemUseCase';
import { DeletePackingItemUseCase } from '@travel/application/use-case/DeletePackingItemUseCase';
import { DeletePackingTemplatesByOwnerUseCase } from '@travel/application/use-case/DeletePackingTemplatesByOwnerUseCase';
import { DeletePackingTemplateUseCase } from '@travel/application/use-case/DeletePackingTemplateUseCase';
import { DeletePlaceCategoriesByOwnerUseCase } from '@travel/application/use-case/DeletePlaceCategoriesByOwnerUseCase';
import { DeletePlaceCategoryUseCase } from '@travel/application/use-case/DeletePlaceCategoryUseCase';
import { DeleteTripBookingUseCase } from '@travel/application/use-case/DeleteTripBookingUseCase';
import { DeleteTripBudgetUseCase } from '@travel/application/use-case/DeleteTripBudgetUseCase';
import { DeleteTripCalendarFeedUseCase } from '@travel/application/use-case/DeleteTripCalendarFeedUseCase';
import { DeleteTripCurrencyPlanUseCase } from '@travel/application/use-case/DeleteTripCurrencyPlanUseCase';
import { DeleteTripPlaceUseCase } from '@travel/application/use-case/DeleteTripPlaceUseCase';
import { DeleteTripSavingsGoalUseCase } from '@travel/application/use-case/DeleteTripSavingsGoalUseCase';
import { DeleteTripsByOwnerUseCase } from '@travel/application/use-case/DeleteTripsByOwnerUseCase';
import { DeleteTripSettlementUseCase } from '@travel/application/use-case/DeleteTripSettlementUseCase';
import { DeleteTripShareUseCase } from '@travel/application/use-case/DeleteTripShareUseCase';
import { DeleteTripUseCase } from '@travel/application/use-case/DeleteTripUseCase';
import { EnsureTripNotIdeaUseCase } from '@travel/application/use-case/EnsureTripNotIdeaUseCase';
import { FindActiveFxAlertsUseCase } from '@travel/application/use-case/FindActiveFxAlertsUseCase';
import { FindHomeTripsUseCase } from '@travel/application/use-case/FindHomeTripsUseCase';
import { FindOwnerTripSavingsGoalsUseCase } from '@travel/application/use-case/FindOwnerTripSavingsGoalsUseCase';
import { FindSettlementByTransactionUseCase } from '@travel/application/use-case/FindSettlementByTransactionUseCase';
import { FindTripCurrencyPlansUseCase } from '@travel/application/use-case/FindTripCurrencyPlansUseCase';
import { FindTripNoticeDataUseCase } from '@travel/application/use-case/FindTripNoticeDataUseCase';
import { FindTripReminderUsersUseCase } from '@travel/application/use-case/FindTripReminderUsersUseCase';
import { FindTripSavingsGoalsUseCase } from '@travel/application/use-case/FindTripSavingsGoalsUseCase';
import { FindTripWalletMarksUseCase } from '@travel/application/use-case/FindTripWalletMarksUseCase';
import { GetActiveTravelModeTripsUseCase } from '@travel/application/use-case/GetActiveTravelModeTripsUseCase';
import { GetAttachmentFileUseCase } from '@travel/application/use-case/GetAttachmentFileUseCase';
import { GetBookingAttachmentsUseCase } from '@travel/application/use-case/GetBookingAttachmentsUseCase';
import { GetChecklistTemplateUseCase } from '@travel/application/use-case/GetChecklistTemplateUseCase';
import { GetGuestExpenseUseCase } from '@travel/application/use-case/GetGuestExpenseUseCase';
import { GetGuestSuggestionsUseCase } from '@travel/application/use-case/GetGuestSuggestionsUseCase';
import { GetHomeChecklistCountsUseCase } from '@travel/application/use-case/GetHomeChecklistCountsUseCase';
import { GetPackingTemplateUseCase } from '@travel/application/use-case/GetPackingTemplateUseCase';
import { GetStoredTripWeatherLinesUseCase } from '@travel/application/use-case/GetStoredTripWeatherLinesUseCase';
import { GetTripBookingsUseCase } from '@travel/application/use-case/GetTripBookingsUseCase';
import { GetTripBookingUseCase } from '@travel/application/use-case/GetTripBookingUseCase';
import { GetTripBudgetUseCase } from '@travel/application/use-case/GetTripBudgetUseCase';
import { GetTripByIdUseCase } from '@travel/application/use-case/GetTripByIdUseCase';
import { GetTripCalendarFeedUseCase } from '@travel/application/use-case/GetTripCalendarFeedUseCase';
import { GetTripChecklistUseCase } from '@travel/application/use-case/GetTripChecklistUseCase';
import { GetTripClosingBaseUseCase } from '@travel/application/use-case/GetTripClosingBaseUseCase';
import { GetTripCurrencyUseCase } from '@travel/application/use-case/GetTripCurrencyUseCase';
import { GetTripFileBytesByOwnerUseCase } from '@travel/application/use-case/GetTripFileBytesByOwnerUseCase';
import { GetTripIdeaBlockersUseCase } from '@travel/application/use-case/GetTripIdeaBlockersUseCase';
import { GetTripItineraryUseCase } from '@travel/application/use-case/GetTripItineraryUseCase';
import { GetTripLookupsUseCase } from '@travel/application/use-case/GetTripLookupsUseCase';
import { GetTripNoticeSettingsUseCase } from '@travel/application/use-case/GetTripNoticeSettingsUseCase';
import { GetTripPackingUseCase } from '@travel/application/use-case/GetTripPackingUseCase';
import { GetTripSavingsGoalUseCase } from '@travel/application/use-case/GetTripSavingsGoalUseCase';
import { GetTripSettlementUseCase } from '@travel/application/use-case/GetTripSettlementUseCase';
import { GetTripSplitUseCase } from '@travel/application/use-case/GetTripSplitUseCase';
import { GetTripWeatherUseCase } from '@travel/application/use-case/GetTripWeatherUseCase';
import { ListChecklistTemplatesUseCase } from '@travel/application/use-case/ListChecklistTemplatesUseCase';
import { ListCompareCandidatesUseCase } from '@travel/application/use-case/ListCompareCandidatesUseCase';
import { ListPackingTemplatesUseCase } from '@travel/application/use-case/ListPackingTemplatesUseCase';
import { ListPlaceCategoriesUseCase } from '@travel/application/use-case/ListPlaceCategoriesUseCase';
import { ListTripPlacesUseCase } from '@travel/application/use-case/ListTripPlacesUseCase';
import { ListTripSettlementsUseCase } from '@travel/application/use-case/ListTripSettlementsUseCase';
import { ListTripsUseCase } from '@travel/application/use-case/ListTripsUseCase';
import { ListVisitedPlacesUseCase } from '@travel/application/use-case/ListVisitedPlacesUseCase';
import { MarkFxAlertSentUseCase } from '@travel/application/use-case/MarkFxAlertSentUseCase';
import { MarkTripWalletUseCase } from '@travel/application/use-case/MarkTripWalletUseCase';
import { PrepareBookingAttachmentUseCase } from '@travel/application/use-case/PrepareBookingAttachmentUseCase';
import { PreviewTripSavingsMoveUseCase } from '@travel/application/use-case/PreviewTripSavingsMoveUseCase';
import { RecordTripCalendarFetchUseCase } from '@travel/application/use-case/RecordTripCalendarFetchUseCase';
import { RedistributeTravelerSharesUseCase } from '@travel/application/use-case/RedistributeTravelerSharesUseCase';
import { ReleaseTripSettlementRowsUseCase } from '@travel/application/use-case/ReleaseTripSettlementRowsUseCase';
import { RemoveOrphanFilesUseCase } from '@travel/application/use-case/RemoveOrphanFilesUseCase';
import { RenameBookingAttachmentUseCase } from '@travel/application/use-case/RenameBookingAttachmentUseCase';
import { RenamePackingCategoryUseCase } from '@travel/application/use-case/RenamePackingCategoryUseCase';
import { ReorderBookingAttachmentsUseCase } from '@travel/application/use-case/ReorderBookingAttachmentsUseCase';
import { ReorderItineraryDayUseCase } from '@travel/application/use-case/ReorderItineraryDayUseCase';
import { ResolveDestinationGeoUseCase } from '@travel/application/use-case/ResolveDestinationGeoUseCase';
import { ResolveTripCalendarFeedUseCase } from '@travel/application/use-case/ResolveTripCalendarFeedUseCase';
import { ResolveTripSettlementUseCase } from '@travel/application/use-case/ResolveTripSettlementUseCase';
import { RotateTripCalendarFeedUseCase } from '@travel/application/use-case/RotateTripCalendarFeedUseCase';
import { SaveTripChecklistAsTemplateUseCase } from '@travel/application/use-case/SaveTripChecklistAsTemplateUseCase';
import { SaveTripPackingAsTemplateUseCase } from '@travel/application/use-case/SaveTripPackingAsTemplateUseCase';
import { SearchDestinationCitiesUseCase } from '@travel/application/use-case/SearchDestinationCitiesUseCase';
import { SetChecklistItemDoneUseCase } from '@travel/application/use-case/SetChecklistItemDoneUseCase';
import { SetDestinationCityUseCase } from '@travel/application/use-case/SetDestinationCityUseCase';
import { SetHomeDismissalUseCase } from '@travel/application/use-case/SetHomeDismissalUseCase';
import { SetItineraryDayUseCase } from '@travel/application/use-case/SetItineraryDayUseCase';
import { SetPackingItemPackedUseCase } from '@travel/application/use-case/SetPackingItemPackedUseCase';
import { SetPlaceVisitedUseCase } from '@travel/application/use-case/SetPlaceVisitedUseCase';
import { SetTravelModeUseCase } from '@travel/application/use-case/SetTravelModeUseCase';
import { SetTripBudgetUseCase } from '@travel/application/use-case/SetTripBudgetUseCase';
import { SetTripClosingPreferenceUseCase } from '@travel/application/use-case/SetTripClosingPreferenceUseCase';
import { SetTripCurrencyPlanUseCase } from '@travel/application/use-case/SetTripCurrencyPlanUseCase';
import { SetTripNoticesMutedUseCase } from '@travel/application/use-case/SetTripNoticesMutedUseCase';
import { SetTripSavingsGoalUseCase } from '@travel/application/use-case/SetTripSavingsGoalUseCase';
import { SetTripSavingsTransferUseCase } from '@travel/application/use-case/SetTripSavingsTransferUseCase';
import { SetTripShareUseCase } from '@travel/application/use-case/SetTripShareUseCase';
import { SetTripSplitGroupsUseCase } from '@travel/application/use-case/SetTripSplitGroupsUseCase';
import { SetTripSplitSettingsUseCase } from '@travel/application/use-case/SetTripSplitSettingsUseCase';
import { SetTripWalletLeftoverKeptUseCase } from '@travel/application/use-case/SetTripWalletLeftoverKeptUseCase';
import { SetTripWalletOpeningRateUseCase } from '@travel/application/use-case/SetTripWalletOpeningRateUseCase';
import { SignAttachmentLinkUseCase } from '@travel/application/use-case/SignAttachmentLinkUseCase';
import { SweepTripAttachmentFilesUseCase } from '@travel/application/use-case/SweepTripAttachmentFilesUseCase';
import { SyncTripClosedUseCase } from '@travel/application/use-case/SyncTripClosedUseCase';
import { TriggerTripAttachmentSweepUseCase } from '@travel/application/use-case/TriggerTripAttachmentSweepUseCase';
import { UnmarkTripWalletUseCase } from '@travel/application/use-case/UnmarkTripWalletUseCase';
import { UnpackTripItemsUseCase } from '@travel/application/use-case/UnpackTripItemsUseCase';
import { UpdateChecklistItemUseCase } from '@travel/application/use-case/UpdateChecklistItemUseCase';
import { UpdateChecklistTemplateUseCase } from '@travel/application/use-case/UpdateChecklistTemplateUseCase';
import { UpdateGuestExpenseUseCase } from '@travel/application/use-case/UpdateGuestExpenseUseCase';
import { UpdateItineraryItemUseCase } from '@travel/application/use-case/UpdateItineraryItemUseCase';
import { UpdatePackingItemUseCase } from '@travel/application/use-case/UpdatePackingItemUseCase';
import { UpdatePackingTemplateUseCase } from '@travel/application/use-case/UpdatePackingTemplateUseCase';
import { UpdatePlaceCategoryUseCase } from '@travel/application/use-case/UpdatePlaceCategoryUseCase';
import { UpdateTripBookingUseCase } from '@travel/application/use-case/UpdateTripBookingUseCase';
import { UpdateTripCalendarFeedUseCase } from '@travel/application/use-case/UpdateTripCalendarFeedUseCase';
import { UpdateTripPlaceUseCase } from '@travel/application/use-case/UpdateTripPlaceUseCase';
import { UpdateTripSettlementUseCase } from '@travel/application/use-case/UpdateTripSettlementUseCase';
import { UpdateTripUseCase } from '@travel/application/use-case/UpdateTripUseCase';
import { WaiveTripDebtUseCase } from '@travel/application/use-case/WaiveTripDebtUseCase';
import { TripBookingAttachmentDatasource } from '@travel/data/datasource/TripBookingAttachmentDatasource';
import { TripBookingDatasource } from '@travel/data/datasource/TripBookingDatasource';
import { TripBudgetDatasource } from '@travel/data/datasource/TripBudgetDatasource';
import { TripCalendarFeedDatasource } from '@travel/data/datasource/TripCalendarFeedDatasource';
import { TripChecklistDatasource } from '@travel/data/datasource/TripChecklistDatasource';
import { TripChecklistTemplateDatasource } from '@travel/data/datasource/TripChecklistTemplateDatasource';
import { TripCurrencyDatasource } from '@travel/data/datasource/TripCurrencyDatasource';
import { TripDatasource } from '@travel/data/datasource/TripDatasource';
import { TripItineraryDatasource } from '@travel/data/datasource/TripItineraryDatasource';
import { TripNoticeDatasource } from '@travel/data/datasource/TripNoticeDatasource';
import { TripPackingDatasource } from '@travel/data/datasource/TripPackingDatasource';
import { TripPackingTemplateDatasource } from '@travel/data/datasource/TripPackingTemplateDatasource';
import { TripPlaceCategoryDatasource } from '@travel/data/datasource/TripPlaceCategoryDatasource';
import { TripPlaceDatasource } from '@travel/data/datasource/TripPlaceDatasource';
import { TripSavingsGoalDatasource } from '@travel/data/datasource/TripSavingsGoalDatasource';
import { TripSettlementDatasource } from '@travel/data/datasource/TripSettlementDatasource';
import { TripSplitDatasource } from '@travel/data/datasource/TripSplitDatasource';
import { TripWeatherDatasource } from '@travel/data/datasource/TripWeatherDatasource';
import { WeatherProvider } from '@travel/data/provider/WeatherProvider';
import { TripBookingAttachmentRepository } from '@travel/data/repository/TripBookingAttachmentRepository';
import { TripBookingRepository } from '@travel/data/repository/TripBookingRepository';
import { TripBudgetRepository } from '@travel/data/repository/TripBudgetRepository';
import { TripCalendarFeedRepository } from '@travel/data/repository/TripCalendarFeedRepository';
import { TripChecklistRepository } from '@travel/data/repository/TripChecklistRepository';
import { TripChecklistTemplateRepository } from '@travel/data/repository/TripChecklistTemplateRepository';
import { TripClosingRepository } from '@travel/data/repository/TripClosingRepository';
import { TripCurrencyRepository } from '@travel/data/repository/TripCurrencyRepository';
import { TripItineraryRepository } from '@travel/data/repository/TripItineraryRepository';
import { TripNoticeRepository } from '@travel/data/repository/TripNoticeRepository';
import { TripPackingRepository } from '@travel/data/repository/TripPackingRepository';
import { TripPackingTemplateRepository } from '@travel/data/repository/TripPackingTemplateRepository';
import { TripPlaceCategoryRepository } from '@travel/data/repository/TripPlaceCategoryRepository';
import { TripPlaceRepository } from '@travel/data/repository/TripPlaceRepository';
import { TripRepository } from '@travel/data/repository/TripRepository';
import { TripSavingsGoalRepository } from '@travel/data/repository/TripSavingsGoalRepository';
import { TripSettlementRepository } from '@travel/data/repository/TripSettlementRepository';
import { TripSplitRepository } from '@travel/data/repository/TripSplitRepository';
import { TripWeatherRepository } from '@travel/data/repository/TripWeatherRepository';

const useCases = [
  EnsureTripNotIdeaUseCase,
  GetTripIdeaBlockersUseCase,
  ApplyDefaultTripShareUseCase,
  BulkTripSharesUseCase,
  CreateGuestExpenseUseCase,
  DeleteGuestExpenseUseCase,
  DeleteTripShareUseCase,
  GetGuestExpenseUseCase,
  GetTripSplitUseCase,
  CreateTripSettlementUseCase,
  DeleteTripSettlementUseCase,
  FindSettlementByTransactionUseCase,
  GetTripSettlementUseCase,
  ListTripSettlementsUseCase,
  ReleaseTripSettlementRowsUseCase,
  ResolveTripSettlementUseCase,
  UpdateTripSettlementUseCase,
  WaiveTripDebtUseCase,
  RedistributeTravelerSharesUseCase,
  SetTripShareUseCase,
  SetTripSplitGroupsUseCase,
  SetTripSplitSettingsUseCase,
  UpdateGuestExpenseUseCase,
  CleanupTripWeatherUseCase,
  GetStoredTripWeatherLinesUseCase,
  GetTripWeatherUseCase,
  ResolveDestinationGeoUseCase,
  SearchDestinationCitiesUseCase,
  SetDestinationCityUseCase,
  AssertTripWalletWritableUseCase,
  CheckTripBudgetNoticesUseCase,
  FindTripNoticeDataUseCase,
  FindTripReminderUsersUseCase,
  GetTripNoticeSettingsUseCase,
  SetTripNoticesMutedUseCase,
  BuildBookingCalendarUseCase,
  BuildTripCalendarUseCase,
  CreateTripCalendarFeedUseCase,
  DeleteTripCalendarFeedUseCase,
  GetTripCalendarFeedUseCase,
  RecordTripCalendarFetchUseCase,
  ResolveTripCalendarFeedUseCase,
  RotateTripCalendarFeedUseCase,
  UpdateTripCalendarFeedUseCase,
  TriggerTripAttachmentSweepUseCase,
  RemoveOrphanFilesUseCase,
  CommitBookingAttachmentUseCase,
  CountBookingAttachmentsUseCase,
  DeleteBookingAttachmentUseCase,
  GetAttachmentFileUseCase,
  GetBookingAttachmentsUseCase,
  GetTripFileBytesByOwnerUseCase,
  PrepareBookingAttachmentUseCase,
  RenameBookingAttachmentUseCase,
  ReorderBookingAttachmentsUseCase,
  SignAttachmentLinkUseCase,
  SweepTripAttachmentFilesUseCase,
  AssertBookingLinkableUseCase,
  CreateTripBookingUseCase,
  DeleteTripBookingUseCase,
  GetTripBookingsUseCase,
  GetTripBookingUseCase,
  UpdateTripBookingUseCase,
  CreateItineraryItemUseCase,
  DeleteItineraryItemUseCase,
  GetTripItineraryUseCase,
  ReorderItineraryDayUseCase,
  SetItineraryDayUseCase,
  UpdateItineraryItemUseCase,
  ClearPlaceVisitedUseCase,
  CreatePlaceCategoryUseCase,
  CreateTripPlaceUseCase,
  DeletePlaceCategoriesByOwnerUseCase,
  DeletePlaceCategoryUseCase,
  DeleteTripPlaceUseCase,
  ListPlaceCategoriesUseCase,
  ListTripPlacesUseCase,
  ListVisitedPlacesUseCase,
  SetPlaceVisitedUseCase,
  UpdatePlaceCategoryUseCase,
  UpdateTripPlaceUseCase,
  AssertTripLinkableUseCase,
  CompareTripsUseCase,
  ConvertMemberTravelersToGuestsUseCase,
  CreateTripUseCase,
  DeleteTripBudgetUseCase,
  DeleteTripCurrencyPlanUseCase,
  FindActiveFxAlertsUseCase,
  FindTripCurrencyPlansUseCase,
  FindTripWalletMarksUseCase,
  GetTripCurrencyUseCase,
  MarkFxAlertSentUseCase,
  MarkTripWalletUseCase,
  SetTripCurrencyPlanUseCase,
  SetTripWalletOpeningRateUseCase,
  UnmarkTripWalletUseCase,
  GetTripSavingsGoalUseCase,
  FindOwnerTripSavingsGoalsUseCase,
  FindTripSavingsGoalsUseCase,
  PreviewTripSavingsMoveUseCase,
  SetTripSavingsGoalUseCase,
  DeleteTripSavingsGoalUseCase,
  SetTripSavingsTransferUseCase,
  ClearTripSavingsTransferUseCase,
  DeleteTripsByOwnerUseCase,
  DeleteTripUseCase,
  GetActiveTravelModeTripsUseCase,
  GetGuestSuggestionsUseCase,
  GetTripBudgetUseCase,
  GetTripClosingBaseUseCase,
  SetTripClosingPreferenceUseCase,
  SetTripWalletLeftoverKeptUseCase,
  SyncTripClosedUseCase,
  GetTripByIdUseCase,
  GetTripLookupsUseCase,
  ListCompareCandidatesUseCase,
  ListTripsUseCase,
  FindHomeTripsUseCase,
  SetHomeDismissalUseCase,
  SetTravelModeUseCase,
  SetTripBudgetUseCase,
  UpdateTripUseCase,
  ApplyChecklistTemplatesUseCase,
  ClearChecklistItemDoneUseCase,
  CreateChecklistItemsUseCase,
  CreateChecklistTemplateUseCase,
  DeleteChecklistItemUseCase,
  DeleteChecklistTemplateUseCase,
  DeleteChecklistTemplatesByOwnerUseCase,
  GetChecklistTemplateUseCase,
  GetHomeChecklistCountsUseCase,
  GetTripChecklistUseCase,
  ListChecklistTemplatesUseCase,
  SaveTripChecklistAsTemplateUseCase,
  SetChecklistItemDoneUseCase,
  UpdateChecklistItemUseCase,
  UpdateChecklistTemplateUseCase,
  ApplyPackingTemplatesUseCase,
  ClearPackingItemPackedUseCase,
  CreatePackingItemsUseCase,
  CreatePackingTemplateUseCase,
  DeletePackingItemUseCase,
  DeletePackingTemplateUseCase,
  DeletePackingTemplatesByOwnerUseCase,
  GetPackingTemplateUseCase,
  GetTripPackingUseCase,
  ListPackingTemplatesUseCase,
  RenamePackingCategoryUseCase,
  SaveTripPackingAsTemplateUseCase,
  SetPackingItemPackedUseCase,
  UnpackTripItemsUseCase,
  UpdatePackingItemUseCase,
  UpdatePackingTemplateUseCase,
];

@Module({
  exports: [...useCases],
  providers: [
    ...useCases,
    { provide: 'ITripWeatherRepository', useClass: TripWeatherRepository },
    { provide: 'ITripWeatherDatasource', useClass: TripWeatherDatasource },
    { provide: 'IWeatherProvider', useClass: WeatherProvider },
    { provide: 'ITripNoticeRepository', useClass: TripNoticeRepository },
    { provide: 'ITripNoticeDatasource', useClass: TripNoticeDatasource },
    { provide: 'ITripRepository', useClass: TripRepository },
    { provide: 'ITripDatasource', useClass: TripDatasource },
    { provide: 'ITripBookingAttachmentRepository', useClass: TripBookingAttachmentRepository },
    { provide: 'ITripBookingAttachmentDatasource', useClass: TripBookingAttachmentDatasource },
    { provide: 'ITripBookingRepository', useClass: TripBookingRepository },
    { provide: 'ITripBookingDatasource', useClass: TripBookingDatasource },
    { provide: 'ITripCalendarFeedRepository', useClass: TripCalendarFeedRepository },
    { provide: 'ITripCalendarFeedDatasource', useClass: TripCalendarFeedDatasource },
    { provide: 'ITripSettlementRepository', useClass: TripSettlementRepository },
    { provide: 'ITripSettlementDatasource', useClass: TripSettlementDatasource },
    { provide: 'ITripSplitRepository', useClass: TripSplitRepository },
    { provide: 'ITripSplitDatasource', useClass: TripSplitDatasource },
    { provide: 'ITripBudgetRepository', useClass: TripBudgetRepository },
    { provide: 'ITripCurrencyRepository', useClass: TripCurrencyRepository },
    { provide: 'ITripClosingRepository', useClass: TripClosingRepository },
    { provide: 'ITripCurrencyDatasource', useClass: TripCurrencyDatasource },
    { provide: 'ITripBudgetDatasource', useClass: TripBudgetDatasource },
    { provide: 'ITripSavingsGoalRepository', useClass: TripSavingsGoalRepository },
    { provide: 'ITripSavingsGoalDatasource', useClass: TripSavingsGoalDatasource },
    { provide: 'ITripItineraryRepository', useClass: TripItineraryRepository },
    { provide: 'ITripItineraryDatasource', useClass: TripItineraryDatasource },
    { provide: 'ITripPlaceRepository', useClass: TripPlaceRepository },
    { provide: 'ITripPlaceDatasource', useClass: TripPlaceDatasource },
    { provide: 'ITripPlaceCategoryRepository', useClass: TripPlaceCategoryRepository },
    { provide: 'ITripPlaceCategoryDatasource', useClass: TripPlaceCategoryDatasource },
    { provide: 'ITripChecklistRepository', useClass: TripChecklistRepository },
    { provide: 'ITripChecklistDatasource', useClass: TripChecklistDatasource },
    { provide: 'ITripChecklistTemplateRepository', useClass: TripChecklistTemplateRepository },
    { provide: 'ITripChecklistTemplateDatasource', useClass: TripChecklistTemplateDatasource },
    { provide: 'ITripPackingRepository', useClass: TripPackingRepository },
    { provide: 'ITripPackingDatasource', useClass: TripPackingDatasource },
    { provide: 'ITripPackingTemplateRepository', useClass: TripPackingTemplateRepository },
    { provide: 'ITripPackingTemplateDatasource', useClass: TripPackingTemplateDatasource },
  ],
})
export class TravelModule {}
