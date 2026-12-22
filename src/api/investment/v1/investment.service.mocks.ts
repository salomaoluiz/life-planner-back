import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { InvestmentService } from '@api/investment/v1/investment.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { AssertGoalItemUseCase } from '@finance/application/use-case/AssertGoalItemUseCase';
import { SyncGoalItemsUseCase } from '@finance/application/use-case/SyncGoalItemsUseCase';
import { AssetDetailView, AssetView } from '@investment/application/service/AssetView';
import { CreateAssetUseCase } from '@investment/application/use-case/CreateAssetUseCase';
import { CreateEventUseCase } from '@investment/application/use-case/CreateEventUseCase';
import { CreateOperationUseCase } from '@investment/application/use-case/CreateOperationUseCase';
import { DeleteAssetUseCase } from '@investment/application/use-case/DeleteAssetUseCase';
import { DeleteOperationUseCase } from '@investment/application/use-case/DeleteOperationUseCase';
import { DeleteValuationUseCase } from '@investment/application/use-case/DeleteValuationUseCase';
import { GetAssetByIdUseCase } from '@investment/application/use-case/GetAssetByIdUseCase';
import { GetAssetsUseCase } from '@investment/application/use-case/GetAssetsUseCase';
import { GetInvestmentsDashboardUseCase } from '@investment/application/use-case/GetInvestmentsDashboardUseCase';
import { GetInvestmentsHomeSummaryUseCase } from '@investment/application/use-case/GetInvestmentsHomeSummaryUseCase';
import { GetPriceHistoryUseCase } from '@investment/application/use-case/GetPriceHistoryUseCase';
import { MaterializeIncomeSeriesUseCase } from '@investment/application/use-case/MaterializeIncomeSeriesUseCase';
import { RefreshQuotesNowUseCase } from '@investment/application/use-case/RefreshQuotesNowUseCase';
import { SearchTickersUseCase } from '@investment/application/use-case/SearchTickersUseCase';
import { UpdateAssetUseCase } from '@investment/application/use-case/UpdateAssetUseCase';
import { UpdateOperationUseCase } from '@investment/application/use-case/UpdateOperationUseCase';
import { UpsertValuationUseCase } from '@investment/application/use-case/UpsertValuationUseCase';
import {
  assetFixture,
  operationFixture,
  valuationFixture,
} from '@investment/domain/entity/mocks/investment.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Decimal8 } from '@shared/infra/decimal';

// region Mocks

const userId = faker.string.uuid();
const familyId = faker.string.uuid();
const asset = assetFixture({ ownerId: userId });
const operation = operationFixture({
  accountId: faker.string.uuid(),
  assetId: asset.id,
  fees: [{ amount: 490, description: null, id: faker.string.uuid(), kind: 'BROKERAGE' as never }],
  generateTransaction: true,
  quantity: Decimal8.parse('18.3572'),
  transactionId: faker.string.uuid(),
  unitPrice: Decimal8.parse('10.5'),
});
const position = {
  averagePrice: '9.82200000',
  cost: 1178640,
  currentUnitPrice: Decimal8.parse('10.53'),
  currentValue: 1263600,
  currentValueDate: '2026-11-01',
  openResult: 84960,
  openResultPercent: 0.0721,
  pendingFractions: [],
  quantity: Decimal8.parse('1200'),
  realizedResult: 31790,
};
const market: AssetView['market'] = { fx: null, priceSource: 'MANUAL', quote: null, usd: null };
const view: AssetView = {
  asset,
  fixedIncome: null,
  market,
  operationCount: 1,
  pendingFractionCount: 0,
  position,
};
const valuation = valuationFixture({ assetId: asset.id });
const detailView: AssetDetailView = {
  ...view,
  operations: [{ costRemoved: 294660, event: null, operation, realizedResult: 31790 }],
  valuations: [valuation],
};
const positionApi = {
  averagePrice: '9.82200000',
  cost: 1178640,
  currentUnitPrice: '10.53',
  currentValue: 1263600,
  currentValueDate: '2026-11-01',
  openResult: 84960,
  openResultPercent: 0.0721,
  pendingFractions: [],
  quantity: '1200',
  realizedResult: 31790,
};

const useCaseMocks = {
  assertGoalItem: { execute: jest.fn() },
  createAsset: { execute: jest.fn() },
  createEvent: { execute: jest.fn() },
  createOperation: { execute: jest.fn() },
  deleteAsset: { execute: jest.fn() },
  deleteOperation: { execute: jest.fn() },
  deleteValuation: { execute: jest.fn() },
  getAssetById: { execute: jest.fn() },
  getAssets: { execute: jest.fn() },
  getInvestmentsDashboard: { execute: jest.fn() },
  getInvestmentsHomeSummary: { execute: jest.fn() },
  getPriceHistory: { execute: jest.fn() },
  getUserFamilyAccess: { execute: jest.fn() },
  materialize: { execute: jest.fn() },
  refreshQuotesNow: { execute: jest.fn() },
  searchTickers: { execute: jest.fn() },
  syncGoalItems: { execute: jest.fn() },
  updateAsset: { execute: jest.fn() },
  updateOperation: { execute: jest.fn() },
  upsertValuation: { execute: jest.fn() },
};

// endregion Mocks

let setup: InvestmentService;

beforeEach(async () => {
  jest.resetAllMocks();
  useCaseMocks.getUserFamilyAccess.execute.mockResolvedValue([{ archived: true, familyId }]);

  const module = await Test.createTestingModule({
    providers: [
      InvestmentService,
      { provide: AssertGoalItemUseCase, useValue: useCaseMocks.assertGoalItem },
      { provide: SyncGoalItemsUseCase, useValue: useCaseMocks.syncGoalItems },
      { provide: CreateAssetUseCase, useValue: useCaseMocks.createAsset },
      { provide: CreateEventUseCase, useValue: useCaseMocks.createEvent },
      { provide: CreateOperationUseCase, useValue: useCaseMocks.createOperation },
      { provide: DeleteAssetUseCase, useValue: useCaseMocks.deleteAsset },
      { provide: DeleteOperationUseCase, useValue: useCaseMocks.deleteOperation },
      { provide: DeleteValuationUseCase, useValue: useCaseMocks.deleteValuation },
      { provide: GetAssetByIdUseCase, useValue: useCaseMocks.getAssetById },
      { provide: GetAssetsUseCase, useValue: useCaseMocks.getAssets },
      {
        provide: GetInvestmentsDashboardUseCase,
        useValue: useCaseMocks.getInvestmentsDashboard,
      },
      {
        provide: GetInvestmentsHomeSummaryUseCase,
        useValue: useCaseMocks.getInvestmentsHomeSummary,
      },
      { provide: GetPriceHistoryUseCase, useValue: useCaseMocks.getPriceHistory },
      { provide: GetUserFamilyAccessUseCase, useValue: useCaseMocks.getUserFamilyAccess },
      { provide: MaterializeIncomeSeriesUseCase, useValue: useCaseMocks.materialize },
      { provide: RefreshQuotesNowUseCase, useValue: useCaseMocks.refreshQuotesNow },
      { provide: SearchTickersUseCase, useValue: useCaseMocks.searchTickers },
      { provide: UpdateAssetUseCase, useValue: useCaseMocks.updateAsset },
      { provide: UpdateOperationUseCase, useValue: useCaseMocks.updateOperation },
      { provide: UpsertValuationUseCase, useValue: useCaseMocks.upsertValuation },
    ],
  }).compile();

  setup = module.get(InvestmentService);
});

const mocks = {
  accessibleOwners: [
    { owner: OwnerType.USER, ownerId: userId },
    { archived: true, owner: OwnerType.FAMILY, ownerId: familyId },
  ],
  asset,
  detailView,
  operation,
  positionApi,
  useCases: useCaseMocks,
  userId,
  valuation,
  view,
};
const spies = {};

export { mocks, setup, spies };
