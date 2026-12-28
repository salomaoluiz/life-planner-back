import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import { FinancingLookupsService } from '@api/finance/v1/financing-lookups.service';
import { MonthService } from '@api/finance/v1/month.service';
import { RoutineLookupsService } from '@api/finance/v1/routine-lookups.service';
import { SplitLookupsService } from '@api/finance/v1/split-lookups.service';
import { TransferLookupsService } from '@api/finance/v1/transfer-lookups.service';
import { TripLookupsService } from '@api/finance/v1/trip-lookups.service';
import { ExpandCategoryIdsUseCase } from '@finance/application/use-case/ExpandCategoryIdsUseCase';
import { GetDailyBalancesUseCase } from '@finance/application/use-case/GetDailyBalancesUseCase';
import { GetInboxProjectionUseCase } from '@finance/application/use-case/GetInboxProjectionUseCase';
import { GetInvoicesForListUseCase } from '@finance/application/use-case/GetInvoicesForListUseCase';
import { GetMonthSummaryUseCase } from '@finance/application/use-case/GetMonthSummaryUseCase';
import { GetProjectionsUseCase } from '@finance/application/use-case/GetProjectionsUseCase';
import { GetTransactionsUseCase } from '@finance/application/use-case/GetTransactionsUseCase';
import { LoadFilterCategoriesUseCase } from '@finance/application/use-case/LoadFilterCategoriesUseCase';
import { MaterializeRecurrencesUseCase } from '@finance/application/use-case/MaterializeRecurrencesUseCase';
import TransactionEntityFixture from '@finance/domain/entity/mocks/TransactionEntity.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const financingLookupsServiceMock = {
  attach: jest.fn(async (_owners: unknown, _rows: unknown, lookups: unknown) => lookups),
};
const routineLookupsServiceMock = {
  attach: jest.fn(async (_owners: unknown, _rows: unknown, lookups: unknown) => lookups),
};
const tripLookupsServiceMock = {
  attach: jest.fn(async (_owners: unknown, _rows: unknown, lookups: unknown) => lookups),
};

// region Mocks

const userId = faker.string.uuid();
const accessibleOwners = [{ owner: OwnerType.USER, ownerId: userId }];
const rowMock = new TransactionEntityFixture().withDate('2026-11-10').build();
const summaryMock = {
  currency: 'BRL',
  expense: 10,
  income: 20,
  projectedExpense: 0,
  projectedIncome: 0,
  toPay: 0,
  toReceive: 0,
};
const dailyResultMock = { accounts: [], days: [], month: '2026-11' };

const financeAccessServiceMock = { resolve: jest.fn() };
const getDailyBalancesUseCaseMock = { execute: jest.fn() };
const getInvoicesForListUseCaseMock = { execute: jest.fn() };
const getMonthSummaryUseCaseMock = { execute: jest.fn() };
const getProjectionsUseCaseMock = { execute: jest.fn() };
const getTransactionsUseCaseMock = { execute: jest.fn() };
const loadFilterCategoriesUseCaseMock = { execute: jest.fn() };
const materializeRecurrencesUseCaseMock = { execute: jest.fn() };

const splitLookupsServiceMock = {
  attach: jest.fn(async (_owners: unknown, _rows: unknown, lookups: unknown) => lookups),
  forInvoices: jest.fn(),
};
const transferLookupsServiceMock = {
  attach: jest.fn(async (_owners: unknown, _rows: unknown, lookups: unknown) => lookups),
};

// endregion Mocks

const getInboxProjectionUseCaseMock = { execute: jest.fn().mockResolvedValue([]) };

const expandCategoryIdsUseCaseMock = { execute: jest.fn().mockResolvedValue([]) };

let setup: MonthService;

beforeEach(async () => {
  jest.resetAllMocks();
  getInboxProjectionUseCaseMock.execute.mockResolvedValue([]);
  expandCategoryIdsUseCaseMock.execute.mockResolvedValue([]);
  financeAccessServiceMock.resolve.mockResolvedValue(accessibleOwners);
  getDailyBalancesUseCaseMock.execute.mockResolvedValue(dailyResultMock);
  getInvoicesForListUseCaseMock.execute.mockResolvedValue([]);
  getMonthSummaryUseCaseMock.execute.mockResolvedValue(summaryMock);
  getProjectionsUseCaseMock.execute.mockResolvedValue([]);
  getTransactionsUseCaseMock.execute.mockResolvedValue({ items: [rowMock], nextCursor: null });
  loadFilterCategoriesUseCaseMock.execute.mockResolvedValue(undefined);
  materializeRecurrencesUseCaseMock.execute.mockResolvedValue(undefined);
  transferLookupsServiceMock.attach.mockImplementation(async (_owners, _rows, lookups) => lookups);
  tripLookupsServiceMock.attach.mockImplementation(async (_owners, _rows, lookups) => lookups);
  routineLookupsServiceMock.attach.mockImplementation(async (_owners, _rows, lookups) => lookups);
  financingLookupsServiceMock.attach.mockImplementation(async (_owners, _rows, lookups) => lookups);
  splitLookupsServiceMock.attach.mockImplementation(async (_owners, _rows, lookups) => lookups);
  splitLookupsServiceMock.forInvoices.mockImplementation(async (_owners, details) =>
    details.map(() => ({})),
  );

  const module = await Test.createTestingModule({
    providers: [
      MonthService,
      { provide: RoutineLookupsService, useValue: routineLookupsServiceMock },
      { provide: TripLookupsService, useValue: tripLookupsServiceMock },
      { provide: FinancingLookupsService, useValue: financingLookupsServiceMock },
      { provide: ExpandCategoryIdsUseCase, useValue: expandCategoryIdsUseCaseMock },
      { provide: FinanceAccessService, useValue: financeAccessServiceMock },
      { provide: GetDailyBalancesUseCase, useValue: getDailyBalancesUseCaseMock },
      { provide: GetInboxProjectionUseCase, useValue: getInboxProjectionUseCaseMock },
      { provide: GetInvoicesForListUseCase, useValue: getInvoicesForListUseCaseMock },
      { provide: GetMonthSummaryUseCase, useValue: getMonthSummaryUseCaseMock },
      { provide: GetProjectionsUseCase, useValue: getProjectionsUseCaseMock },
      { provide: GetTransactionsUseCase, useValue: getTransactionsUseCaseMock },
      { provide: LoadFilterCategoriesUseCase, useValue: loadFilterCategoriesUseCaseMock },
      { provide: MaterializeRecurrencesUseCase, useValue: materializeRecurrencesUseCaseMock },
      { provide: SplitLookupsService, useValue: splitLookupsServiceMock },
      { provide: TransferLookupsService, useValue: transferLookupsServiceMock },
    ],
  }).compile();

  setup = module.get(MonthService);
});

const mocks = {
  accessibleOwners,
  expandCategoryIdsUseCase: expandCategoryIdsUseCaseMock,
  financeAccessService: financeAccessServiceMock,
  getDailyBalancesUseCase: getDailyBalancesUseCaseMock,
  getInboxProjectionUseCase: getInboxProjectionUseCaseMock,
  getInvoicesForListUseCase: getInvoicesForListUseCaseMock,
  getMonthSummaryUseCase: getMonthSummaryUseCaseMock,
  getProjectionsUseCase: getProjectionsUseCaseMock,
  getTransactionsUseCase: getTransactionsUseCaseMock,
  loadFilterCategoriesUseCase: loadFilterCategoriesUseCaseMock,
  materializeRecurrencesUseCase: materializeRecurrencesUseCaseMock,
  row: rowMock,
  summary: summaryMock,
  userId,
};
const spies = {
  routineLookupsService: routineLookupsServiceMock,
  splitLookupsService: splitLookupsServiceMock,
  transferLookupsService: transferLookupsServiceMock,
};

export { mocks, setup, spies };
