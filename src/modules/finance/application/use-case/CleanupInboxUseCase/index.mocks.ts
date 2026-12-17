import { Test } from '@nestjs/testing';

import { CleanupInboxUseCase } from './index';

// region Mocks

const inboxRepositoryMock = { deleteClosedInboxItems: jest.fn().mockResolvedValue(4) };

// endregion Mocks

let setup: CleanupInboxUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  inboxRepositoryMock.deleteClosedInboxItems.mockResolvedValue(4);

  const module = await Test.createTestingModule({
    providers: [
      CleanupInboxUseCase,
      { provide: 'IFinanceInboxRepository', useValue: inboxRepositoryMock },
    ],
  }).compile();

  setup = module.get(CleanupInboxUseCase);
});

const mocks = { inboxRepository: inboxRepositoryMock };
const spies = {};

export { mocks, setup, spies };
