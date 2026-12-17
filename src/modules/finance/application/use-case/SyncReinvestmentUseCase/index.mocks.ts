import { Test } from '@nestjs/testing';

import InvestmentReinvestmentSettingsEntity from '@finance/domain/entity/InvestmentReinvestmentSettingsEntity';
import FinanceInboxItemEntityFixture from '@finance/domain/entity/mocks/FinanceInboxItemEntity.fixture';
import { FinanceInboxSource, FinanceInboxStatus } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { SyncReinvestmentUseCase } from './index';

function createInput() {
  return {
    locale: 'pt-BR' as const,
    missingFxCount: 0,
    month: '2026-12',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    totalCents: 12000,
  };
}
const settingsOn = new InvestmentReinvestmentSettingsEntity({
  accountId: 'account-1',
  categoryId: 'category-1',
  enabled: true,
  owner: OwnerType.USER,
  ownerId: 'user-1',
  updatedAt: new Date('2026-12-01T10:00:00.000Z'),
});
const createdItem = new FinanceInboxItemEntityFixture()
  .withAmount(15000)
  .withMonth('2026-12-01')
  .withSource(FinanceInboxSource.REINVESTMENT)
  .withStatus(FinanceInboxStatus.OPEN)
  .build();
const updatedItem = { ...createdItem, amount: 30000 };
const inboxRepositoryMock = {
  createInboxItem: jest.fn(),
  deleteInboxItem: jest.fn(),
  findReinvestmentForSync: jest.fn(),
  updateInboxItem: jest.fn(),
};
let setup: SyncReinvestmentUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  inboxRepositoryMock.createInboxItem.mockResolvedValue(createdItem);
  inboxRepositoryMock.deleteInboxItem.mockResolvedValue(undefined);
  inboxRepositoryMock.findReinvestmentForSync.mockResolvedValue({
    items: [],
    settings: settingsOn,
  });
  inboxRepositoryMock.updateInboxItem.mockResolvedValue(updatedItem);

  const module = await Test.createTestingModule({
    providers: [
      SyncReinvestmentUseCase,
      { provide: 'IFinanceInboxRepository', useValue: inboxRepositoryMock },
    ],
  }).compile();

  setup = module.get(SyncReinvestmentUseCase);
});

const mocks = {
  createdItem,
  createInput,
  inboxRepository: inboxRepositoryMock,
  settingsOn,
  updatedItem,
};

export { mocks, setup, spies };

const spies = {};
