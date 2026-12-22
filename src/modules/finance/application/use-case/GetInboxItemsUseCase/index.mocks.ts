import { Test } from '@nestjs/testing';

import { GoalItemsGate } from '@finance/application/service/GoalItemsGate';
import FinanceInboxItemEntityFixture from '@finance/domain/entity/mocks/FinanceInboxItemEntity.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { GetInboxItemsUseCase } from './index';

// region Mocks

const inboxItemMock = new FinanceInboxItemEntityFixture().build();
const personal = { owner: OwnerType.USER, ownerId: 'user-1' };
const family = { owner: OwnerType.FAMILY, ownerId: 'family-1' };
const archivedFamily = { archived: true, owner: OwnerType.FAMILY, ownerId: 'archived-1' };
const accessibleOwners = [personal, family, archivedFamily];
const inboxRepositoryMock = { findOpenInboxItems: jest.fn().mockResolvedValue([]) };
const goalItemsGateMock = { run: jest.fn().mockResolvedValue(undefined) };

// endregion Mocks

let setup: GetInboxItemsUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  inboxRepositoryMock.findOpenInboxItems.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      GetInboxItemsUseCase,
      { provide: 'IFinanceInboxRepository', useValue: inboxRepositoryMock },
      { provide: GoalItemsGate, useValue: goalItemsGateMock },
    ],
  }).compile();

  setup = module.get(GetInboxItemsUseCase);
});

const mocks = {
  accessibleOwners,
  archivedFamily,
  family,
  goalItemsGate: goalItemsGateMock,
  inboxItem: inboxItemMock,
  inboxRepository: inboxRepositoryMock,
  personal,
};
const spies = {};

export { mocks, setup, spies };
