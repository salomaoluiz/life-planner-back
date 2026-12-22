import { Test } from '@nestjs/testing';

import { GoalItemsGate } from '@finance/application/service/GoalItemsGate';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { GetInboxCountUseCase } from './index';

// region Mocks

const personal = { owner: OwnerType.USER, ownerId: 'user-1' };
const family = { owner: OwnerType.FAMILY, ownerId: 'family-1' };
const archivedFamily = { archived: true, owner: OwnerType.FAMILY, ownerId: 'archived-1' };
const accessibleOwners = [personal, family, archivedFamily];
const inboxRepositoryMock = { countOpenInboxItems: jest.fn().mockResolvedValue(3) };
const goalItemsGateMock = { run: jest.fn().mockResolvedValue(undefined) };

// endregion Mocks

let setup: GetInboxCountUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  inboxRepositoryMock.countOpenInboxItems.mockResolvedValue(3);

  const module = await Test.createTestingModule({
    providers: [
      GetInboxCountUseCase,
      { provide: 'IFinanceInboxRepository', useValue: inboxRepositoryMock },
      { provide: GoalItemsGate, useValue: goalItemsGateMock },
    ],
  }).compile();

  setup = module.get(GetInboxCountUseCase);
});

const mocks = {
  accessibleOwners,
  archivedFamily,
  family,
  goalItemsGate: goalItemsGateMock,
  inboxRepository: inboxRepositoryMock,
  personal,
};
const spies = {};

export { mocks, setup, spies };
