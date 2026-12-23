import { Test } from '@nestjs/testing';

import { GoalItemsGate } from '@finance/application/service/GoalItemsGate';
import { GetUpcomingInboxItemsUseCase } from '@finance/application/use-case/GetUpcomingInboxItemsUseCase';
import FinanceInboxItemEntityFixture from '@finance/domain/entity/mocks/FinanceInboxItemEntity.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { GetInboxProjectionUseCase } from './index';

// region Mocks

const item = Object.assign(new FinanceInboxItemEntityFixture().build(), {
  accountId: 'account-1',
  amount: 10000,
  date: '2026-12-14',
});
const personal = { owner: OwnerType.USER, ownerId: 'user-1' };
const family = { owner: OwnerType.FAMILY, ownerId: 'family-1' };
const archivedFamily = { archived: true, owner: OwnerType.FAMILY, ownerId: 'archived-1' };
const accessibleOwners = [personal, family, archivedFamily];
const inboxRepositoryMock = { findOpenInboxItems: jest.fn().mockResolvedValue([item]) };
const goalItemsGateMock = { run: jest.fn().mockResolvedValue(undefined) };
const upcomingItem = {
  accountId: 'account-1',
  amount: 393610,
  assetId: null,
  categoryId: 'category-1',
  date: '2027-01-10',
  description: 'Apartment · parcela 15 de 360',
  estimated: false,
  key: 'FINANCING:financing-1:2027-01',
  kind: 'EXPENSE',
  month: '2027-01',
  originId: 'financing-1',
  owner: 'USER',
  ownerId: 'user-1',
  source: 'FINANCING',
  toAccountId: null,
};
const upcomingUseCaseMock = {
  execute: jest.fn().mockResolvedValue({ items: [upcomingItem] }),
};

// endregion Mocks

let setup: GetInboxProjectionUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  inboxRepositoryMock.findOpenInboxItems.mockResolvedValue([item]);
  upcomingUseCaseMock.execute.mockResolvedValue({ items: [upcomingItem] });

  const module = await Test.createTestingModule({
    providers: [
      GetInboxProjectionUseCase,
      { provide: 'IFinanceInboxRepository', useValue: inboxRepositoryMock },
      { provide: GoalItemsGate, useValue: goalItemsGateMock },
      { provide: GetUpcomingInboxItemsUseCase, useValue: upcomingUseCaseMock },
    ],
  }).compile();

  setup = module.get(GetInboxProjectionUseCase);
});

const mocks = {
  accessibleOwners,
  archivedFamily,
  family,
  goalItemsGate: goalItemsGateMock,
  inboxRepository: inboxRepositoryMock,
  item,
  personal,
  upcomingItem,
  upcomingUseCase: upcomingUseCaseMock,
};
const spies = {};

export { mocks, setup, spies };
