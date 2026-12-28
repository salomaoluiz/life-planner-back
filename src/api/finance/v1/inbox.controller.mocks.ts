import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { InboxUpcomingService } from '@api/finance/v1/inbox-upcoming.service';
import { InboxController } from '@api/finance/v1/inbox.controller';
import { InboxService } from '@api/finance/v1/inbox.service';
import { HttpResponse } from '@shared/infra/http/request-context';
import { JwtPayload } from '@shared/infra/jwt/types';

// region Mocks

const userId = faker.string.uuid();
const itemId = faker.string.uuid();
const requestMock = { user: { id: userId } } as JwtPayload & Request;
const itemApiMock = {
  accountId: null,
  amount: 1234,
  categoryId: null,
  createdAt: '2026-12-16T15:02:11.000Z',
  creditCardId: null,
  currency: 'BRL',
  date: '2026-12-16',
  description: 'Bakery',
  id: itemId,
  kind: 'EXPENSE',
  missingFxCount: 0,
  month: null,
  owner: 'USER',
  ownerId: userId,
  source: 'API',
  sourceText: null,
  tokenName: null,
};
const listApiMock = { count: 1, items: [itemApiMock], upcomingOrigins: [] };
const upcomingApiMock = {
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
const inboxUpcomingServiceMock = { findAll: jest.fn().mockResolvedValue(upcomingApiMock) };

const inboxServiceMock = {
  count: jest.fn().mockResolvedValue({ count: 1 }),
  createExternal: jest
    .fn()
    .mockResolvedValue({ duplicate: false, id: itemId, message: 'Para lançar: Bakery · R$ 12,34' }),
  discard: jest.fn().mockResolvedValue(itemApiMock),
  findAll: jest.fn().mockResolvedValue(listApiMock),
  restore: jest.fn().mockResolvedValue(itemApiMock),
};
const apiToken = {
  id: faker.string.uuid(),
  owner: 'USER' as const,
  ownerId: userId,
  scope: 'FINANCE_INBOX_CREATE' as const,
  userId,
};
const externalRequestMock = { apiToken } as unknown as { apiToken: typeof apiToken } & Request;
const responseSetHeaderMock = jest.fn();
const responseMock = { setHeader: responseSetHeaderMock } as unknown as HttpResponse;

// endregion Mocks

let setup: InboxController;

beforeEach(async () => {
  jest.clearAllMocks();
  inboxServiceMock.count.mockResolvedValue({ count: 1 });
  inboxServiceMock.createExternal.mockResolvedValue({
    duplicate: false,
    id: itemId,
    message: 'Para lançar: Bakery · R$ 12,34',
  });
  inboxServiceMock.discard.mockResolvedValue(itemApiMock);
  inboxServiceMock.findAll.mockResolvedValue(listApiMock);
  inboxServiceMock.restore.mockResolvedValue(itemApiMock);
  inboxUpcomingServiceMock.findAll.mockResolvedValue(upcomingApiMock);
  responseSetHeaderMock.mockReset();

  const module = await Test.createTestingModule({
    controllers: [InboxController],
    providers: [
      { provide: InboxService, useValue: inboxServiceMock },
      { provide: InboxUpcomingService, useValue: inboxUpcomingServiceMock },
    ],
  }).compile();

  setup = module.get(InboxController);
});

const mocks = {
  apiToken,
  externalRequest: externalRequestMock,
  inboxService: inboxServiceMock,
  inboxUpcomingService: inboxUpcomingServiceMock,
  itemApi: itemApiMock,
  itemId,
  listApi: listApiMock,
  request: requestMock,
  response: responseMock,
  responseSetHeader: responseSetHeaderMock,
  upcomingApi: upcomingApiMock,
  userId,
};
const spies = {};

export { mocks, setup, spies };
