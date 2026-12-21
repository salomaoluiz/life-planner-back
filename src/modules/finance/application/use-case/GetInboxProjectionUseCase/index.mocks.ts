import { Test } from '@nestjs/testing';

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

// endregion Mocks

let setup: GetInboxProjectionUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  inboxRepositoryMock.findOpenInboxItems.mockResolvedValue([item]);

  const module = await Test.createTestingModule({
    providers: [
      GetInboxProjectionUseCase,
      { provide: 'IFinanceInboxRepository', useValue: inboxRepositoryMock },
    ],
  }).compile();

  setup = module.get(GetInboxProjectionUseCase);
});

const mocks = {
  accessibleOwners,
  archivedFamily,
  family,
  inboxRepository: inboxRepositoryMock,
  item,
  personal,
};
const spies = {};

export { mocks, setup, spies };
