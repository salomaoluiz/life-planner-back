import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { InboxEtagGuard } from '@api/finance/v1/inbox-etag';
import { InboxController } from '@api/finance/v1/inbox.controller';
import { InboxService } from '@api/finance/v1/inbox.service';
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
const listApiMock = { count: 1, items: [itemApiMock] };

const inboxServiceMock = {
  count: jest.fn().mockResolvedValue({ count: 1 }),
  discard: jest.fn().mockResolvedValue(itemApiMock),
  findAll: jest.fn().mockResolvedValue(listApiMock),
  restore: jest.fn().mockResolvedValue(itemApiMock),
};

// endregion Mocks

let setup: InboxController;

beforeEach(async () => {
  jest.clearAllMocks();
  inboxServiceMock.count.mockResolvedValue({ count: 1 });
  inboxServiceMock.discard.mockResolvedValue(itemApiMock);
  inboxServiceMock.findAll.mockResolvedValue(listApiMock);
  inboxServiceMock.restore.mockResolvedValue(itemApiMock);

  const module = await Test.createTestingModule({
    controllers: [InboxController],
    providers: [{ provide: InboxService, useValue: inboxServiceMock }],
  })
    .overrideGuard(InboxEtagGuard)
    .useValue({ canActivate: () => true })
    .compile();

  setup = module.get(InboxController);
});

const mocks = {
  inboxService: inboxServiceMock,
  itemApi: itemApiMock,
  itemId,
  listApi: listApiMock,
  request: requestMock,
  userId,
};
const spies = {};

export { mocks, setup, spies };
