import { Test } from '@nestjs/testing';

import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import FinanceInboxItemEntityFixture from '@finance/domain/entity/mocks/FinanceInboxItemEntity.fixture';
import { FinanceInboxStatus } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { DiscardInboxItemUseCase } from './index';

// region Mocks

const personal = { owner: OwnerType.USER, ownerId: 'user-1' };
const family = { owner: OwnerType.FAMILY, ownerId: 'family-1' };
const archivedFamily = { archived: true, owner: OwnerType.FAMILY, ownerId: 'archived-1' };
const accessibleOwners = [personal, family, archivedFamily];
const openItemMock = new FinanceInboxItemEntity({
  ...new FinanceInboxItemEntityFixture().withAmount(5000).build(),
  owner: OwnerType.USER,
  ownerId: 'user-1',
});
const discardedItemMock = new FinanceInboxItemEntity({
  ...openItemMock,
  status: FinanceInboxStatus.DISCARDED,
});

const inboxRepositoryMock = {
  findInboxItemById: jest.fn().mockResolvedValue(openItemMock),
  updateInboxItem: jest.fn().mockResolvedValue(discardedItemMock),
};

// endregion Mocks

let setup: DiscardInboxItemUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  inboxRepositoryMock.findInboxItemById.mockResolvedValue(openItemMock);
  inboxRepositoryMock.updateInboxItem.mockResolvedValue(discardedItemMock);

  const module = await Test.createTestingModule({
    providers: [
      DiscardInboxItemUseCase,
      { provide: 'IFinanceInboxRepository', useValue: inboxRepositoryMock },
    ],
  }).compile();

  setup = module.get(DiscardInboxItemUseCase);
});

const mocks = {
  accessibleOwners,
  archivedFamily,
  discardedItem: discardedItemMock,
  family,
  inboxRepository: inboxRepositoryMock,
  openItem: openItemMock,
  personal,
};
const spies = {};

export { mocks, setup, spies };
