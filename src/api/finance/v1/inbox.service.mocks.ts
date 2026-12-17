import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import { InboxService } from '@api/finance/v1/inbox.service';
import { DiscardInboxItemUseCase } from '@finance/application/use-case/DiscardInboxItemUseCase';
import { GetInboxCountUseCase } from '@finance/application/use-case/GetInboxCountUseCase';
import { GetInboxItemsUseCase } from '@finance/application/use-case/GetInboxItemsUseCase';
import { RestoreInboxItemUseCase } from '@finance/application/use-case/RestoreInboxItemUseCase';
import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import { FinanceInboxKind, FinanceInboxSource, FinanceInboxStatus } from '@finance/domain/enum';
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
const financeAccessServiceMock = { resolve: jest.fn().mockResolvedValue(accessibleOwners) };
const getInboxCountUseCaseMock = { execute: jest.fn().mockResolvedValue(1) };
const getInboxItemsUseCaseMock = { execute: jest.fn().mockResolvedValue([itemMock]) };

// endregion Mocks

let setup: InboxService;

beforeEach(async () => {
  jest.clearAllMocks();
  discardInboxItemUseCaseMock.execute.mockResolvedValue({
    ...itemMock,
    status: FinanceInboxStatus.DISCARDED,
  });
  restoreInboxItemUseCaseMock.execute.mockResolvedValue(itemMock);
  financeAccessServiceMock.resolve.mockResolvedValue(accessibleOwners);
  getInboxCountUseCaseMock.execute.mockResolvedValue(1);
  getInboxItemsUseCaseMock.execute.mockResolvedValue([itemMock]);

  const module = await Test.createTestingModule({
    providers: [
      InboxService,
      { provide: DiscardInboxItemUseCase, useValue: discardInboxItemUseCaseMock },
      { provide: FinanceAccessService, useValue: financeAccessServiceMock },
      { provide: GetInboxCountUseCase, useValue: getInboxCountUseCaseMock },
      { provide: GetInboxItemsUseCase, useValue: getInboxItemsUseCaseMock },
      { provide: RestoreInboxItemUseCase, useValue: restoreInboxItemUseCaseMock },
    ],
  }).compile();

  setup = module.get(InboxService);
});

const mocks = {
  accessibleOwners,
  discardInboxItemUseCase: discardInboxItemUseCaseMock,
  financeAccessService: financeAccessServiceMock,
  getInboxCountUseCase: getInboxCountUseCaseMock,
  getInboxItemsUseCase: getInboxItemsUseCaseMock,
  item: itemMock,
  itemApi: itemApiMock,
  restoreInboxItemUseCase: restoreInboxItemUseCaseMock,
  userId,
};
const spies = {};

export { mocks, setup, spies };
