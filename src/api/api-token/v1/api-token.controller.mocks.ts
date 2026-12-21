import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { ApiTokenController } from '@api/api-token/v1/api-token.controller';
import { ApiTokenService } from '@api/api-token/v1/api-token.service';
import { JwtPayload } from '@shared/infra/jwt/types';

// region Mocks

const userId = faker.string.uuid();
const tokenId = faker.string.uuid();
const createdAt = '2026-12-16T12:00:00.000Z';
const itemApiMock = {
  createdAt,
  expiresAt: null,
  id: tokenId,
  lastUsedAt: null,
  name: 'iPhone Wallet',
  owner: 'USER',
  ownerId: userId,
  ownerName: 'Test User',
  prefix: 'Ab12',
  scope: 'FINANCE_INBOX_CREATE',
  state: 'ACTIVE',
};
const createdApiMock = { item: itemApiMock, token: 'lpt_raw' };
const requestMock = { user: { id: userId } } as JwtPayload & Request;
const apiTokenServiceMock = {
  create: jest.fn().mockResolvedValue(createdApiMock),
  findAll: jest.fn().mockResolvedValue({ items: [itemApiMock] }),
  revoke: jest.fn().mockResolvedValue(undefined),
  update: jest.fn().mockResolvedValue(itemApiMock),
};

// endregion Mocks

let setup: ApiTokenController;

beforeEach(async () => {
  jest.clearAllMocks();
  apiTokenServiceMock.create.mockResolvedValue(createdApiMock);
  apiTokenServiceMock.findAll.mockResolvedValue({ items: [itemApiMock] });
  apiTokenServiceMock.revoke.mockResolvedValue(undefined);
  apiTokenServiceMock.update.mockResolvedValue(itemApiMock);

  const module = await Test.createTestingModule({
    controllers: [ApiTokenController],
    providers: [{ provide: ApiTokenService, useValue: apiTokenServiceMock }],
  }).compile();

  setup = module.get(ApiTokenController);
});

const mocks = {
  createdApi: createdApiMock,
  itemApi: itemApiMock,
  request: requestMock,
  service: apiTokenServiceMock,
  tokenId,
  userId,
};
const spies = {};

export { mocks, setup, spies };
