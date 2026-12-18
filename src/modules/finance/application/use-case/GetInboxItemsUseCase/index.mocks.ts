import { Test } from '@nestjs/testing';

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

// endregion Mocks

let setup: GetInboxItemsUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  inboxRepositoryMock.findOpenInboxItems.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      GetInboxItemsUseCase,
      { provide: 'IFinanceInboxRepository', useValue: inboxRepositoryMock },
    ],
  }).compile();

  setup = module.get(GetInboxItemsUseCase);
});

const mocks = {
  accessibleOwners,
  archivedFamily,
  family,
  inboxItem: inboxItemMock,
  inboxRepository: inboxRepositoryMock,
  personal,
};
const spies = {};

export { mocks, setup, spies };
