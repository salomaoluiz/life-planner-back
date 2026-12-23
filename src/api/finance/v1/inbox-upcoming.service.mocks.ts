import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import { InboxUpcomingService } from '@api/finance/v1/inbox-upcoming.service';
import { GetUpcomingInboxItemsUseCase } from '@finance/application/use-case/GetUpcomingInboxItemsUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// region Mocks

const userId = faker.string.uuid();
const accessibleOwners = [{ owner: OwnerType.USER, ownerId: userId }];
const result = {
  from: '2027-01',
  fxMissingCount: 0,
  items: [],
  origins: [],
  to: '2027-12',
  totals: {
    amount: 0,
    byMonth: [],
    bySource: { FINANCING: 0, GOAL: 0, REINVESTMENT: 0 },
    count: 0,
  },
};
const financeAccessServiceMock = { resolve: jest.fn().mockResolvedValue(accessibleOwners) };
const getUpcomingInboxItemsUseCaseMock = { execute: jest.fn().mockResolvedValue(result) };

// endregion Mocks

let setup: InboxUpcomingService;

beforeEach(async () => {
  jest.clearAllMocks();
  financeAccessServiceMock.resolve.mockResolvedValue(accessibleOwners);
  getUpcomingInboxItemsUseCaseMock.execute.mockResolvedValue(result);

  const module = await Test.createTestingModule({
    providers: [
      InboxUpcomingService,
      { provide: FinanceAccessService, useValue: financeAccessServiceMock },
      { provide: GetUpcomingInboxItemsUseCase, useValue: getUpcomingInboxItemsUseCaseMock },
    ],
  }).compile();

  setup = module.get(InboxUpcomingService);
});

const mocks = {
  accessibleOwners,
  financeAccessService: financeAccessServiceMock,
  getUpcomingInboxItemsUseCase: getUpcomingInboxItemsUseCaseMock,
  result,
  userId,
};
const spies = {};

export { mocks, setup, spies };
