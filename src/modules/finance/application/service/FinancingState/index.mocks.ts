import { Test } from '@nestjs/testing';

import FinanceInboxItemEntityFixture from '@finance/domain/entity/mocks/FinanceInboxItemEntity.fixture';
import { buildFinancing } from '@finance/domain/entity/mocks/FinancingEntity.fixture';
import { FinanceInboxSource, FinanceInboxStatus } from '@finance/domain/enum';

import { FinancingStateService } from './index';

function buildItem(status: FinanceInboxStatus, description = 'Car · parcela 1 de 25') {
  return {
    ...new FinanceInboxItemEntityFixture()
      .withSource(FinanceInboxSource.FINANCING)
      .withStatus(status)
      .build(),
    description,
    financingId: 'financing-1',
    id: 'item-1',
  };
}

const spies = {
  createInboxItem: jest.fn(),
  deleteInboxItem: jest.fn(),
  findFinancingEvents: jest.fn(),
  findFinancingItems: jest.fn(),
  findFinancingPayments: jest.fn(),
  updateInboxItem: jest.fn(),
};
let setup: FinancingStateService;

beforeEach(async () => {
  jest.clearAllMocks();
  spies.createInboxItem.mockResolvedValue(buildItem(FinanceInboxStatus.OPEN));
  spies.updateInboxItem.mockResolvedValue(buildItem(FinanceInboxStatus.OPEN));
  spies.findFinancingEvents.mockResolvedValue([]);
  spies.findFinancingItems.mockResolvedValue([]);
  spies.findFinancingPayments.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      FinancingStateService,
      {
        provide: 'IFinanceFinancingRepository',
        useValue: {
          findFinancingEvents: spies.findFinancingEvents,
          findFinancingPayments: spies.findFinancingPayments,
        },
      },
      {
        provide: 'IFinanceInboxRepository',
        useValue: {
          createInboxItem: spies.createInboxItem,
          deleteInboxItem: spies.deleteInboxItem,
          findFinancingItems: spies.findFinancingItems,
          updateInboxItem: spies.updateInboxItem,
        },
      },
    ],
  }).compile();

  setup = module.get(FinancingStateService);
});

export { buildFinancing, buildItem, setup, spies };
