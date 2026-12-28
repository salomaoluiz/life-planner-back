import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { ReadActivitySnapshotUseCase } from '@activity/application/use-case/ReadActivitySnapshotUseCase';
import { RecordActivityUseCase } from '@activity/application/use-case/RecordActivityUseCase';
import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import { FinancingLookupsService } from '@api/finance/v1/financing-lookups.service';
import { RoutineLookupsService } from '@api/finance/v1/routine-lookups.service';
import { SplitLookupsService } from '@api/finance/v1/split-lookups.service';
import { TransactionService } from '@api/finance/v1/transaction.service';
import { TransferLookupsService } from '@api/finance/v1/transfer-lookups.service';
import { TripLinkService } from '@api/finance/v1/trip-link.service';
import { TripLookupsService } from '@api/finance/v1/trip-lookups.service';
import { ConfirmEstimatedAmountsUseCase } from '@finance/application/use-case/ConfirmEstimatedAmountsUseCase';
import { ConfirmProjectedTransactionUseCase } from '@finance/application/use-case/ConfirmProjectedTransactionUseCase';
import { ConfirmTransactionAmountUseCase } from '@finance/application/use-case/ConfirmTransactionAmountUseCase';
import { CreateTransactionUseCase } from '@finance/application/use-case/CreateTransactionUseCase';
import { DeleteTransactionUseCase } from '@finance/application/use-case/DeleteTransactionUseCase';
import { FindTransactionFinancingUseCase } from '@finance/application/use-case/FindTransactionFinancingUseCase';
import { GetTransactionByIdUseCase } from '@finance/application/use-case/GetTransactionByIdUseCase';
import { GetTransactionsUseCase } from '@finance/application/use-case/GetTransactionsUseCase';
import { MaterializeRecurrencesUseCase } from '@finance/application/use-case/MaterializeRecurrencesUseCase';
import { ResolveCardRowsPaidUseCase } from '@finance/application/use-case/ResolveCardRowsPaidUseCase';
import { SyncFinancingItemsUseCase } from '@finance/application/use-case/SyncFinancingItemsUseCase';
import { UnlinkTransactionFromFinancingUseCase } from '@finance/application/use-case/UnlinkTransactionFromFinancingUseCase';
import { UpdateTransactionUseCase } from '@finance/application/use-case/UpdateTransactionUseCase';
import { TransactionType } from '@finance/domain/enum';
import { FindIncomeByTransactionIdUseCase } from '@investment/application/use-case/FindIncomeByTransactionIdUseCase';
import { FindOperationByTransactionIdUseCase } from '@investment/application/use-case/FindOperationByTransactionIdUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { FindSettlementByTransactionUseCase } from '@travel/application/use-case/FindSettlementByTransactionUseCase';
import { FindUserByIdUseCase } from '@user/application/use-case/FindUserByIdUseCase';

const tripLinkServiceMock = {
  applyDefaultShare: jest.fn().mockResolvedValue(undefined),
  resolve: jest.fn().mockResolvedValue({}),
};
const financingLookupsServiceMock = {
  attach: jest.fn(async (_owners: unknown, _rows: unknown, lookups: unknown) => lookups),
};
const findTransactionFinancingUseCaseMock = { execute: jest.fn().mockResolvedValue(null) };
const syncFinancingItemsUseCaseMock = { execute: jest.fn().mockResolvedValue(undefined) };
const unlinkTransactionFromFinancingUseCaseMock = {
  execute: jest.fn().mockResolvedValue(undefined),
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
const accountId = faker.string.uuid();
const categoryId = faker.string.uuid();
const tagId = faker.string.uuid();
const transactionResultMock = {
  account: { icon: 'bank', id: accountId, name: 'Checking' },
  accountId,
  category: {
    excludeFromTotals: false,
    icon: 'cart',
    iconColor: '#2E7D32',
    id: categoryId,
    name: 'Groceries',
    systemKey: null,
  },
  categoryId,
  createdAt: new Date('2026-10-04T12:00:00.000Z'),
  creditCard: null,
  creditCardId: null,
  currency: 'BRL',
  date: '2026-10-03',
  description: 'Weekly groceries',
  earlyPayment: null,
  id: faker.string.uuid(),
  installmentCount: null,
  installmentNumber: null,
  installmentPlanId: null,
  invoiceMonth: null,
  notes: null,
  occurrenceCount: null,
  occurrenceNumber: null,
  owner: OwnerType.USER,
  ownerId: userId,
  paid: true,
  recurrenceFrequency: null,
  recurrenceId: null,
  tags: [{ id: tagId, name: 'home' }],
  type: TransactionType.EXPENSE,
  updatedAt: new Date('2026-10-04T13:00:00.000Z'),
  value: 23490,
};
// Spec 079: ids only, no nulls, no timestamps; the referenced entities once in `lookups`.
const transactionItemMock = {
  accountId,
  categoryId,
  currency: 'BRL',
  date: '2026-10-03',
  description: 'Weekly groceries',
  id: transactionResultMock.id,
  owner: 'USER',
  ownerId: userId,
  paid: true,
  tagIds: [tagId],
  type: 'EXPENSE',
  value: 23490,
};
const transactionLookupsMock = {
  accounts: { [accountId]: { icon: 'bank', name: 'Checking' } },
  categories: { [categoryId]: { icon: 'cart', iconColor: '#2E7D32', name: 'Groceries' } },
  creditCards: {},
  tags: { [tagId]: { name: 'home' } },
};
const transactionApiMock = { item: transactionItemMock, lookups: transactionLookupsMock };

const confirmEstimatedAmountsUseCaseMock = {
  execute: jest.fn().mockResolvedValue([{ id: 'row-1', iofAmount: 35, value: 1035 }]),
};
const confirmTransactionAmountUseCaseMock = { execute: jest.fn() };
const confirmProjectedTransactionUseCaseMock = {
  execute: jest.fn().mockResolvedValue({ overLimit: false, transaction: transactionResultMock }),
};
const createTransactionUseCaseMock = {
  execute: jest.fn().mockResolvedValue({ overLimit: false, transaction: transactionResultMock }),
};
const deleteTransactionUseCaseMock = { execute: jest.fn().mockResolvedValue(undefined) };
const financeAccessServiceMock = { resolve: jest.fn().mockResolvedValue(accessibleOwners) };
const findIncomeByTransactionIdUseCaseMock = { execute: jest.fn().mockResolvedValue(undefined) };
const findOperationByTransactionIdUseCaseMock = { execute: jest.fn().mockResolvedValue(undefined) };
const findUserByIdUseCaseMock = {
  execute: jest.fn().mockResolvedValue({ id: userId, name: 'Test User' }),
};
const getTransactionByIdUseCaseMock = {
  execute: jest.fn().mockResolvedValue(transactionResultMock),
};
const getTransactionsUseCaseMock = {
  execute: jest.fn().mockResolvedValue({ items: [transactionResultMock], nextCursor: null }),
};
const readActivitySnapshotUseCaseMock = { execute: jest.fn() };
const recordActivityUseCaseMock = { execute: jest.fn().mockResolvedValue(undefined) };
const resolveCardRowsPaidUseCaseMock = {
  execute: jest.fn().mockImplementation(async ({ transactions }) => transactions),
};
const updateTransactionUseCaseMock = {
  execute: jest.fn().mockResolvedValue({ overLimit: false, transaction: transactionResultMock }),
};

const materializeRecurrencesUseCaseMock = { execute: jest.fn().mockResolvedValue(undefined) };

const splitLookupsServiceMock = {
  attach: jest.fn(async (_owners: unknown, _rows: unknown, lookups: unknown) => lookups),
};
const transferLookupsServiceMock = {
  attach: jest.fn(async (_owners: unknown, _rows: unknown, lookups: unknown) => lookups),
};

// endregion Mocks

let setup: TransactionService;

beforeEach(async () => {
  jest.clearAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      TransactionService,
      { provide: TripLinkService, useValue: tripLinkServiceMock },
      { provide: RoutineLookupsService, useValue: routineLookupsServiceMock },
      { provide: TripLookupsService, useValue: tripLookupsServiceMock },
      { provide: FinancingLookupsService, useValue: financingLookupsServiceMock },
      { provide: FindTransactionFinancingUseCase, useValue: findTransactionFinancingUseCaseMock },
      { provide: SyncFinancingItemsUseCase, useValue: syncFinancingItemsUseCaseMock },
      {
        provide: UnlinkTransactionFromFinancingUseCase,
        useValue: unlinkTransactionFromFinancingUseCaseMock,
      },
      {
        provide: ConfirmProjectedTransactionUseCase,
        useValue: confirmProjectedTransactionUseCaseMock,
      },
      { provide: ConfirmEstimatedAmountsUseCase, useValue: confirmEstimatedAmountsUseCaseMock },
      { provide: ConfirmTransactionAmountUseCase, useValue: confirmTransactionAmountUseCaseMock },
      { provide: CreateTransactionUseCase, useValue: createTransactionUseCaseMock },
      { provide: DeleteTransactionUseCase, useValue: deleteTransactionUseCaseMock },
      { provide: FinanceAccessService, useValue: financeAccessServiceMock },
      { provide: FindIncomeByTransactionIdUseCase, useValue: findIncomeByTransactionIdUseCaseMock },
      { provide: FindSettlementByTransactionUseCase, useValue: { execute: jest.fn() } },
      {
        provide: FindOperationByTransactionIdUseCase,
        useValue: findOperationByTransactionIdUseCaseMock,
      },
      { provide: FindUserByIdUseCase, useValue: findUserByIdUseCaseMock },
      { provide: GetTransactionByIdUseCase, useValue: getTransactionByIdUseCaseMock },
      { provide: GetTransactionsUseCase, useValue: getTransactionsUseCaseMock },
      { provide: ReadActivitySnapshotUseCase, useValue: readActivitySnapshotUseCaseMock },
      { provide: RecordActivityUseCase, useValue: recordActivityUseCaseMock },
      { provide: ResolveCardRowsPaidUseCase, useValue: resolveCardRowsPaidUseCaseMock },
      { provide: UpdateTransactionUseCase, useValue: updateTransactionUseCaseMock },
      { provide: SplitLookupsService, useValue: splitLookupsServiceMock },
      { provide: TransferLookupsService, useValue: transferLookupsServiceMock },
      { provide: MaterializeRecurrencesUseCase, useValue: materializeRecurrencesUseCaseMock },
    ],
  }).compile();

  setup = module.get(TransactionService);
});

const mocks = {
  accessibleOwners,
  confirmEstimatedAmountsUseCase: confirmEstimatedAmountsUseCaseMock,
  confirmProjectedTransactionUseCase: confirmProjectedTransactionUseCaseMock,
  confirmTransactionAmountUseCase: confirmTransactionAmountUseCaseMock,
  createTransactionUseCase: createTransactionUseCaseMock,
  deleteTransactionUseCase: deleteTransactionUseCaseMock,
  findIncomeByTransactionIdUseCase: findIncomeByTransactionIdUseCaseMock,
  findOperationByTransactionIdUseCase: findOperationByTransactionIdUseCaseMock,
  findUserByIdUseCase: findUserByIdUseCaseMock,
  getTransactionByIdUseCase: getTransactionByIdUseCaseMock,
  getTransactionsUseCase: getTransactionsUseCaseMock,
  materializeRecurrencesUseCase: materializeRecurrencesUseCaseMock,
  readActivitySnapshotUseCase: readActivitySnapshotUseCaseMock,
  recordActivityUseCase: recordActivityUseCaseMock,
  resolveCardRowsPaidUseCase: resolveCardRowsPaidUseCaseMock,
  transactionApi: transactionApiMock,
  transactionItem: transactionItemMock,
  transactionLookups: transactionLookupsMock,
  transactionResult: transactionResultMock,
  updateTransactionUseCase: updateTransactionUseCaseMock,
  userId,
};
const spies = {
  findTransactionFinancing: findTransactionFinancingUseCaseMock,
  routineLookupsService: routineLookupsServiceMock,
  splitLookupsService: splitLookupsServiceMock,
  syncFinancingItems: syncFinancingItemsUseCaseMock,
  transferLookupsService: transferLookupsServiceMock,
  tripLinkService: tripLinkServiceMock,
  unlinkFromFinancing: unlinkTransactionFromFinancingUseCaseMock,
};

export { mocks, setup, spies };
