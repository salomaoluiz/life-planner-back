import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import { InboxService } from '@api/finance/v1/inbox.service';
import { CreateExternalInboxItemUseCase } from '@finance/application/use-case/CreateExternalInboxItemUseCase';
import { DiscardInboxItemUseCase } from '@finance/application/use-case/DiscardInboxItemUseCase';
import { GetFinancingItemPanelsUseCase } from '@finance/application/use-case/GetFinancingItemPanelsUseCase';
import { GetGoalItemPanelsUseCase } from '@finance/application/use-case/GetGoalItemPanelsUseCase';
import { GetInboxCountUseCase } from '@finance/application/use-case/GetInboxCountUseCase';
import { GetInboxItemsUseCase } from '@finance/application/use-case/GetInboxItemsUseCase';
import { GetUpcomingInboxItemsUseCase } from '@finance/application/use-case/GetUpcomingInboxItemsUseCase';
import { MaterializeFinancingItemsUseCase } from '@finance/application/use-case/MaterializeFinancingItemsUseCase';
import { RestoreInboxItemUseCase } from '@finance/application/use-case/RestoreInboxItemUseCase';
import { SkipGoalMonthUseCase } from '@finance/application/use-case/SkipGoalMonthUseCase';
import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import { FinanceInboxKind, FinanceInboxSource, FinanceInboxStatus } from '@finance/domain/enum';
import { GetNotificationPreferencesUseCase } from '@notification/application/use-case/GetNotificationPreferencesUseCase';
import { defaultPreferences } from '@notification/domain/entity/NotificationPreferences';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// region Mocks

const userId = faker.string.uuid();
const cardId = faker.string.uuid();
const tokenId = faker.string.uuid();
const createdAt = new Date('2026-12-16T15:02:11.000Z');
const accessibleOwners = [{ owner: OwnerType.USER, ownerId: userId }];
const itemMock = new FinanceInboxItemEntity({
  accountId: null,
  amount: 1234,
  categoryId: null,
  createdAt,
  creditCardId: cardId,
  currency: 'BRL',
  date: '2026-12-16',
  description: 'Bakery',
  id: faker.string.uuid(),
  kind: FinanceInboxKind.EXPENSE,
  missingFxCount: 0,
  month: null,
  owner: OwnerType.USER,
  ownerId: userId,
  source: FinanceInboxSource.API,
  sourceText: 'Blue card',
  status: FinanceInboxStatus.OPEN,
  tokenId,
  tokenName: 'iPhone Wallet',
  updatedAt: createdAt,
});
const itemApiMock = {
  accountId: null,
  amount: 1234,
  categoryId: null,
  createdAt: '2026-12-16T15:02:11.000Z',
  creditCardId: cardId,
  currency: 'BRL',
  date: '2026-12-16',
  description: 'Bakery',
  id: itemMock.id,
  kind: 'EXPENSE',
  missingFxCount: 0,
  month: null,
  owner: 'USER',
  ownerId: userId,
  source: 'API',
  sourceText: 'Blue card',
  tokenName: 'iPhone Wallet',
};

const discardInboxItemUseCaseMock = {
  execute: jest.fn().mockResolvedValue({ ...itemMock, status: FinanceInboxStatus.DISCARDED }),
};
const restoreInboxItemUseCaseMock = { execute: jest.fn().mockResolvedValue(itemMock) };
const createExternalInboxItemUseCaseMock = {
  execute: jest.fn().mockResolvedValue({
    duplicate: false,
    id: itemMock.id,
    message: 'Para lançar: Bakery · R$ 12,34',
  }),
};
const preferences = {
  ...defaultPreferences(userId),
  locale: 'pt-BR' as const,
  timeZone: 'America/Sao_Paulo',
};
const getNotificationPreferencesUseCaseMock = {
  execute: jest.fn().mockResolvedValue({ disabledFamilyIds: [], preferences }),
};
const financeAccessServiceMock = { resolve: jest.fn().mockResolvedValue(accessibleOwners) };
const getFinancingItemPanelsUseCaseMock = { execute: jest.fn().mockResolvedValue([]) };
const getGoalItemPanelsUseCaseMock = { execute: jest.fn().mockResolvedValue([]) };
const skipGoalMonthUseCaseMock = { execute: jest.fn().mockResolvedValue(undefined) };
const materializeFinancingItemsUseCaseMock = { execute: jest.fn().mockResolvedValue(0) };
const getInboxCountUseCaseMock = { execute: jest.fn().mockResolvedValue(1) };
const getInboxItemsUseCaseMock = { execute: jest.fn().mockResolvedValue([itemMock]) };
const upcomingOriginMock = {
  amount: 393610,
  color: null,
  count: 12,
  current: { inboxItemId: null, month: '2026-12', state: 'NONE' },
  estimated: false,
  firstMonth: '2027-01',
  icon: null,
  lastMonth: '2027-12',
  name: 'Apartment',
  next: { amount: 393610, date: '2027-01-10', key: 'FINANCING:id:2027-01' },
  originId: faker.string.uuid(),
  ownerId: userId,
  source: 'FINANCING',
};
const getUpcomingInboxItemsUseCaseMock = {
  execute: jest.fn().mockResolvedValue({ origins: [upcomingOriginMock] }),
};

// endregion Mocks

let setup: InboxService;

beforeEach(async () => {
  jest.clearAllMocks();
  discardInboxItemUseCaseMock.execute.mockResolvedValue({
    ...itemMock,
    status: FinanceInboxStatus.DISCARDED,
  });
  restoreInboxItemUseCaseMock.execute.mockResolvedValue(itemMock);
  createExternalInboxItemUseCaseMock.execute.mockResolvedValue({
    duplicate: false,
    id: itemMock.id,
    message: 'Para lançar: Bakery · R$ 12,34',
  });
  getNotificationPreferencesUseCaseMock.execute.mockResolvedValue({
    disabledFamilyIds: [],
    preferences,
  });
  financeAccessServiceMock.resolve.mockResolvedValue(accessibleOwners);
  getInboxCountUseCaseMock.execute.mockResolvedValue(1);
  getFinancingItemPanelsUseCaseMock.execute.mockResolvedValue([]);
  getGoalItemPanelsUseCaseMock.execute.mockResolvedValue([]);
  skipGoalMonthUseCaseMock.execute.mockResolvedValue(undefined);
  materializeFinancingItemsUseCaseMock.execute.mockResolvedValue(0);
  getInboxItemsUseCaseMock.execute.mockResolvedValue([itemMock]);
  getUpcomingInboxItemsUseCaseMock.execute.mockResolvedValue({ origins: [upcomingOriginMock] });

  const module = await Test.createTestingModule({
    providers: [
      InboxService,
      { provide: DiscardInboxItemUseCase, useValue: discardInboxItemUseCaseMock },
      { provide: FinanceAccessService, useValue: financeAccessServiceMock },
      { provide: GetInboxCountUseCase, useValue: getInboxCountUseCaseMock },
      { provide: GetFinancingItemPanelsUseCase, useValue: getFinancingItemPanelsUseCaseMock },
      { provide: GetGoalItemPanelsUseCase, useValue: getGoalItemPanelsUseCaseMock },
      { provide: SkipGoalMonthUseCase, useValue: skipGoalMonthUseCaseMock },
      {
        provide: MaterializeFinancingItemsUseCase,
        useValue: materializeFinancingItemsUseCaseMock,
      },
      { provide: GetInboxItemsUseCase, useValue: getInboxItemsUseCaseMock },
      { provide: GetUpcomingInboxItemsUseCase, useValue: getUpcomingInboxItemsUseCaseMock },
      { provide: RestoreInboxItemUseCase, useValue: restoreInboxItemUseCaseMock },
      { provide: CreateExternalInboxItemUseCase, useValue: createExternalInboxItemUseCaseMock },
      {
        provide: GetNotificationPreferencesUseCase,
        useValue: getNotificationPreferencesUseCaseMock,
      },
    ],
  }).compile();

  setup = module.get(InboxService);
});

const mocks = {
  accessibleOwners,
  createExternalInboxItemUseCase: createExternalInboxItemUseCaseMock,
  discardInboxItemUseCase: discardInboxItemUseCaseMock,
  financeAccessService: financeAccessServiceMock,
  getFinancingItemPanelsUseCase: getFinancingItemPanelsUseCaseMock,
  getGoalItemPanelsUseCase: getGoalItemPanelsUseCaseMock,
  getInboxCountUseCase: getInboxCountUseCaseMock,
  getInboxItemsUseCase: getInboxItemsUseCaseMock,
  getNotificationPreferencesUseCase: getNotificationPreferencesUseCaseMock,
  getUpcomingInboxItemsUseCase: getUpcomingInboxItemsUseCaseMock,
  item: itemMock,
  itemApi: itemApiMock,
  materializeFinancingItemsUseCase: materializeFinancingItemsUseCaseMock,
  preferences,
  restoreInboxItemUseCase: restoreInboxItemUseCaseMock,
  skipGoalMonthUseCase: skipGoalMonthUseCaseMock,
  upcomingOrigin: upcomingOriginMock,
  userId,
};
const spies = {};

export { mocks, setup, spies };
