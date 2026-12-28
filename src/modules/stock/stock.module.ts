import { Module } from '@nestjs/common';

import { StockForecastGate } from '@stock/application/service/StockForecastGate';
import { AddPurchaseRowByCodeUseCase } from '@stock/application/use-case/AddPurchaseRowByCodeUseCase';
import { AddShoppingListRowUseCase } from '@stock/application/use-case/AddShoppingListRowUseCase';
import { BackfillStockEmbeddingsUseCase } from '@stock/application/use-case/BackfillStockEmbeddingsUseCase';
import { ChangePurchaseStatusUseCase } from '@stock/application/use-case/ChangePurchaseStatusUseCase';
import { ClearClosingDraftUseCase } from '@stock/application/use-case/ClearClosingDraftUseCase';
import { ClosePurchaseUseCase } from '@stock/application/use-case/ClosePurchaseUseCase';
import { ClosingLockUseCase } from '@stock/application/use-case/ClosingLockUseCase';
import { ConsumeAiUsageUseCase } from '@stock/application/use-case/ConsumeAiUsageUseCase';
import { ConsumeForRoutineMarkUseCase } from '@stock/application/use-case/ConsumeForRoutineMarkUseCase';
import { CreateBrandUseCase } from '@stock/application/use-case/CreateBrandUseCase';
import { CreateMarketUseCase } from '@stock/application/use-case/CreateMarketUseCase';
import { CreateShoppingListUseCase } from '@stock/application/use-case/CreateShoppingListUseCase';
import { CreateStockCategorySuggestionsUseCase } from '@stock/application/use-case/CreateStockCategorySuggestionsUseCase';
import { CreateStockCategoryUseCase } from '@stock/application/use-case/CreateStockCategoryUseCase';
import { CreateStockItemUseCase } from '@stock/application/use-case/CreateStockItemUseCase';
import { CreateStockLocationSuggestionsUseCase } from '@stock/application/use-case/CreateStockLocationSuggestionsUseCase';
import { CreateStockLocationUseCase } from '@stock/application/use-case/CreateStockLocationUseCase';
import { CreateStockMovementUseCase } from '@stock/application/use-case/CreateStockMovementUseCase';
import { DeleteBrandUseCase } from '@stock/application/use-case/DeleteBrandUseCase';
import { DeleteClosedPurchaseUseCase } from '@stock/application/use-case/DeleteClosedPurchaseUseCase';
import { DeletePurchaseRowUseCase } from '@stock/application/use-case/DeletePurchaseRowUseCase';
import { DeleteShoppingListRowUseCase } from '@stock/application/use-case/DeleteShoppingListRowUseCase';
import { DeleteStockCategoryUseCase } from '@stock/application/use-case/DeleteStockCategoryUseCase';
import { DeleteStockItemsByOwnerUseCase } from '@stock/application/use-case/DeleteStockItemsByOwnerUseCase';
import { DeleteStockItemUseCase } from '@stock/application/use-case/DeleteStockItemUseCase';
import { DeleteStockLocationUseCase } from '@stock/application/use-case/DeleteStockLocationUseCase';
import { DismissGroupSuggestionUseCase } from '@stock/application/use-case/DismissGroupSuggestionUseCase';
import { DismissLeftoverUseCase } from '@stock/application/use-case/DismissLeftoverUseCase';
import { EnsureDefaultShoppingListUseCase } from '@stock/application/use-case/EnsureDefaultShoppingListUseCase';
import { FindExpiringLotsForOwnersUseCase } from '@stock/application/use-case/FindExpiringLotsForOwnersUseCase';
import { FindItemsByBarcodeUseCase } from '@stock/application/use-case/FindItemsByBarcodeUseCase';
import { FindItemsByNameKeysUseCase } from '@stock/application/use-case/FindItemsByNameKeysUseCase';
import { GetAiUsageUseCase } from '@stock/application/use-case/GetAiUsageUseCase';
import { GetBrandPricesUseCase } from '@stock/application/use-case/GetBrandPricesUseCase';
import { GetClosePreviewUseCase } from '@stock/application/use-case/GetClosePreviewUseCase';
import { GetConsumptionWeeksUseCase } from '@stock/application/use-case/GetConsumptionWeeksUseCase';
import { GetFrequentStockItemsUseCase } from '@stock/application/use-case/GetFrequentStockItemsUseCase';
import { GetGroupSuggestionsUseCase } from '@stock/application/use-case/GetGroupSuggestionsUseCase';
import { GetItemPricesUseCase } from '@stock/application/use-case/GetItemPricesUseCase';
import { GetItemsStockSnapshotUseCase } from '@stock/application/use-case/GetItemsStockSnapshotUseCase';
import { GetListPurchasesUseCase } from '@stock/application/use-case/GetListPurchasesUseCase';
import { GetMarketsUseCase } from '@stock/application/use-case/GetMarketsUseCase';
import { GetOwnerChangePreviewUseCase } from '@stock/application/use-case/GetOwnerChangePreviewUseCase';
import { GetPendingPurchasesUseCase } from '@stock/application/use-case/GetPendingPurchasesUseCase';
import { GetPurchaseEventsUseCase } from '@stock/application/use-case/GetPurchaseEventsUseCase';
import { GetPurchaseUseCase } from '@stock/application/use-case/GetPurchaseUseCase';
import { GetRestockSummaryUseCase } from '@stock/application/use-case/GetRestockSummaryUseCase';
import { GetRoutineConsumptionValuesUseCase } from '@stock/application/use-case/GetRoutineConsumptionValuesUseCase';
import { GetShoppingListByIdUseCase } from '@stock/application/use-case/GetShoppingListByIdUseCase';
import { GetShoppingListsUseCase } from '@stock/application/use-case/GetShoppingListsUseCase';
import { GetStockCategoriesUseCase } from '@stock/application/use-case/GetStockCategoriesUseCase';
import { GetStockItemByIdUseCase } from '@stock/application/use-case/GetStockItemByIdUseCase';
import { GetStockItemsUseCase } from '@stock/application/use-case/GetStockItemsUseCase';
import { GetStockLocationByIdUseCase } from '@stock/application/use-case/GetStockLocationByIdUseCase';
import { GetStockLocationsUseCase } from '@stock/application/use-case/GetStockLocationsUseCase';
import { GetStockMovementsUseCase } from '@stock/application/use-case/GetStockMovementsUseCase';
import { GetWasteUseCase } from '@stock/application/use-case/GetWasteUseCase';
import { HasStockItemsByOwnerUseCase } from '@stock/application/use-case/HasStockItemsByOwnerUseCase';
import { MergePurchaseUseCase } from '@stock/application/use-case/MergePurchaseUseCase';
import { MergeStockItemsUseCase } from '@stock/application/use-case/MergeStockItemsUseCase';
import { RefreshStaleForecastsUseCase } from '@stock/application/use-case/RefreshStaleForecastsUseCase';
import { RefreshStockEmbeddingUseCase } from '@stock/application/use-case/RefreshStockEmbeddingUseCase';
import { RevertRoutineConsumptionUseCase } from '@stock/application/use-case/RevertRoutineConsumptionUseCase';
import { SaveClosingDraftUseCase } from '@stock/application/use-case/SaveClosingDraftUseCase';
import { SetGestureExpirationUseCase } from '@stock/application/use-case/SetGestureExpirationUseCase';
import { SetScheduledDemandsUseCase } from '@stock/application/use-case/SetScheduledDemandsUseCase';
import { SplitStockBrandUseCase } from '@stock/application/use-case/SplitStockBrandUseCase';
import { StartPurchaseUseCase } from '@stock/application/use-case/StartPurchaseUseCase';
import { SuggestStockItemsUseCase } from '@stock/application/use-case/SuggestStockItemsUseCase';
import { SuggestStockItemUseCase } from '@stock/application/use-case/SuggestStockItemUseCase';
import { UndoStockGestureUseCase } from '@stock/application/use-case/UndoStockGestureUseCase';
import { UpdateBrandUseCase } from '@stock/application/use-case/UpdateBrandUseCase';
import { UpdateClosedPurchaseUseCase } from '@stock/application/use-case/UpdateClosedPurchaseUseCase';
import { UpdateMarketUseCase } from '@stock/application/use-case/UpdateMarketUseCase';
import { UpdateShoppingListRowUseCase } from '@stock/application/use-case/UpdateShoppingListRowUseCase';
import { UpdateShoppingListUseCase } from '@stock/application/use-case/UpdateShoppingListUseCase';
import { UpdateStockCategoryUseCase } from '@stock/application/use-case/UpdateStockCategoryUseCase';
import { UpdateStockItemUseCase } from '@stock/application/use-case/UpdateStockItemUseCase';
import { UpdateStockLocationUseCase } from '@stock/application/use-case/UpdateStockLocationUseCase';
import { UpsertPurchaseRowUseCase } from '@stock/application/use-case/UpsertPurchaseRowUseCase';
import { AiUsageDatasource } from '@stock/data/datasource/AiUsageDatasource';
import { ShoppingListDatasource } from '@stock/data/datasource/ShoppingListDatasource';
import { StockCatalogDatasource } from '@stock/data/datasource/StockCatalogDatasource';
import { StockDatasource } from '@stock/data/datasource/StockDatasource';
import { StockDemandDatasource } from '@stock/data/datasource/StockDemandDatasource';
import { StockSuggestionDatasource } from '@stock/data/datasource/StockSuggestionDatasource';
import { AiUsageRepository } from '@stock/data/repository/AiUsageRepository';
import { MarketRepository } from '@stock/data/repository/MarketRepository';
import { PurchaseRepository } from '@stock/data/repository/PurchaseRepository';
import { ShoppingListRepository } from '@stock/data/repository/ShoppingListRepository';
import { StockBrandRepository } from '@stock/data/repository/StockBrandRepository';
import { StockCatalogRepository } from '@stock/data/repository/StockCatalogRepository';
import { StockDemandRepository } from '@stock/data/repository/StockDemandRepository';
import { StockRepository } from '@stock/data/repository/StockRepository';
import { StockSuggestionRepository } from '@stock/data/repository/StockSuggestionRepository';

const useCases = [
  ChangePurchaseStatusUseCase,
  ClearClosingDraftUseCase,
  ClosePurchaseUseCase,
  ClosingLockUseCase,
  CreateMarketUseCase,
  DeleteClosedPurchaseUseCase,
  DeletePurchaseRowUseCase,
  GetClosePreviewUseCase,
  GetItemPricesUseCase,
  GetListPurchasesUseCase,
  GetMarketsUseCase,
  GetPendingPurchasesUseCase,
  GetPurchaseUseCase,
  GetPurchaseEventsUseCase,
  MergePurchaseUseCase,
  SaveClosingDraftUseCase,
  StartPurchaseUseCase,
  UpdateClosedPurchaseUseCase,
  UpdateMarketUseCase,
  UpsertPurchaseRowUseCase,
  AddPurchaseRowByCodeUseCase,
  CreateBrandUseCase,
  DeleteBrandUseCase,
  DismissGroupSuggestionUseCase,
  GetBrandPricesUseCase,
  GetGroupSuggestionsUseCase,
  MergeStockItemsUseCase,
  SplitStockBrandUseCase,
  UpdateBrandUseCase,
  AddShoppingListRowUseCase,
  CreateShoppingListUseCase,
  DeleteShoppingListRowUseCase,
  EnsureDefaultShoppingListUseCase,
  GetRestockSummaryUseCase,
  GetShoppingListByIdUseCase,
  GetShoppingListsUseCase,
  UpdateShoppingListRowUseCase,
  UpdateShoppingListUseCase,
  BackfillStockEmbeddingsUseCase,
  CreateStockCategorySuggestionsUseCase,
  CreateStockCategoryUseCase,
  CreateStockItemUseCase,
  CreateStockLocationSuggestionsUseCase,
  CreateStockLocationUseCase,
  CreateStockMovementUseCase,
  DeleteStockCategoryUseCase,
  DeleteStockItemsByOwnerUseCase,
  DeleteStockItemUseCase,
  DeleteStockLocationUseCase,
  ConsumeAiUsageUseCase,
  FindItemsByBarcodeUseCase,
  GetAiUsageUseCase,
  DismissLeftoverUseCase,
  GetConsumptionWeeksUseCase,
  FindExpiringLotsForOwnersUseCase,
  GetFrequentStockItemsUseCase,
  GetOwnerChangePreviewUseCase,
  RefreshStaleForecastsUseCase,
  GetStockCategoriesUseCase,
  GetStockItemByIdUseCase,
  GetStockItemsUseCase,
  GetStockLocationByIdUseCase,
  GetStockLocationsUseCase,
  GetStockMovementsUseCase,
  GetWasteUseCase,
  HasStockItemsByOwnerUseCase,
  RefreshStockEmbeddingUseCase,
  SetGestureExpirationUseCase,
  SuggestStockItemsUseCase,
  SuggestStockItemUseCase,
  UndoStockGestureUseCase,
  ConsumeForRoutineMarkUseCase,
  RevertRoutineConsumptionUseCase,
  GetRoutineConsumptionValuesUseCase,
  GetItemsStockSnapshotUseCase,
  SetScheduledDemandsUseCase,
  FindItemsByNameKeysUseCase,
  UpdateStockCategoryUseCase,
  UpdateStockItemUseCase,
  UpdateStockLocationUseCase,
];

@Module({
  exports: [...useCases],
  providers: [
    ...useCases,
    StockForecastGate,
    { provide: 'IAiUsageDatasource', useClass: AiUsageDatasource },
    { provide: 'IAiUsageRepository', useClass: AiUsageRepository },
    { provide: 'IMarketRepository', useClass: MarketRepository },
    { provide: 'IPurchaseRepository', useClass: PurchaseRepository },
    { provide: 'IShoppingListDatasource', useClass: ShoppingListDatasource },
    { provide: 'IShoppingListRepository', useClass: ShoppingListRepository },
    { provide: 'IStockBrandRepository', useClass: StockBrandRepository },
    { provide: 'IStockCatalogDatasource', useClass: StockCatalogDatasource },
    { provide: 'IStockCatalogRepository', useClass: StockCatalogRepository },
    { provide: 'IStockDatasource', useClass: StockDatasource },
    { provide: 'IStockDemandDatasource', useClass: StockDemandDatasource },
    { provide: 'IStockDemandRepository', useClass: StockDemandRepository },
    { provide: 'IStockRepository', useClass: StockRepository },
    { provide: 'IStockSuggestionDatasource', useClass: StockSuggestionDatasource },
    { provide: 'IStockSuggestionRepository', useClass: StockSuggestionRepository },
  ],
})
export class StockModule {}
