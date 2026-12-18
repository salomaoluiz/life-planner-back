import { Test } from '@nestjs/testing';

import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import FinanceInboxItemEntityFixture from '@finance/domain/entity/mocks/FinanceInboxItemEntity.fixture';
import { FinanceInboxStatus } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { RestoreInboxItemUseCase } from './index';

// region Mocks

const personal = { owner: OwnerType.USER, ownerId: 'user-1' };
const family = { owner: OwnerType.FAMILY, ownerId: 'family-1' };
const archivedFamily = { archived: true, owner: OwnerType.FAMILY, ownerId: 'archived-1' };
const accessibleOwners = [personal, family, archivedFamily];
const openItemMock = new FinanceInboxItemEntity({
  ...new FinanceInboxItemEntityFixture().build(),
  owner: OwnerType.USER,
  ownerId: 'user-1',
});
const discardedItemMock = new FinanceInboxItemEntity({
  ...openItemMock,
  discardedAmount: openItemMock.amount,
  discardedAt: new Date('2026-12-20T10:00:00.000Z'),
  discardedBy: 'user-1',
  status: FinanceInboxStatus.DISCARDED,
});

const inboxRepositoryMock = {
  findInboxItemById: jest.fn().mockResolvedValue(discardedItemMock),
  updateInboxItem: jest.fn().mockResolvedValue(openItemMock),
};

// endregion Mocks

let setup: RestoreInboxItemUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  inboxRepositoryMock.findInboxItemById.mockResolvedValue(discardedItemMock);
  inboxRepositoryMock.updateInboxItem.mockResolvedValue(openItemMock);

  const module = await Test.createTestingModule({
    providers: [
      RestoreInboxItemUseCase,
      { provide: 'IFinanceInboxRepository', useValue: inboxRepositoryMock },
    ],
  }).compile();

  setup = module.get(RestoreInboxItemUseCase);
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
