import { Test } from '@nestjs/testing';

import { ApiTokenMapper } from '@api-token/data/datasource/mapper/ApiTokenMapper';
import { ApiToken } from '@db/client';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { ApiTokenRepository } from './index';

// region Mocks

jest.mock('@api-token/data/datasource/mapper/ApiTokenMapper');

const tokenEntityMock = {
  createdAt: new Date('2026-12-16T12:00:00.000Z'),
  expiresAt: null,
  id: 'token-1',
  lastUsedAt: null,
  name: 'iPhone Wallet',
  owner: OwnerType.USER,
  ownerId: 'user-1',
  prefix: 'Ab12',
  revokedAt: null,
  scope: 'FINANCE_INBOX_CREATE',
  tokenHash: 'a'.repeat(64),
  userId: 'user-1',
};
const rowMock = { id: 'token-1' } as ApiToken;
const tokenDatasourceMock = {
  countActive: jest.fn().mockResolvedValue(2),
  create: jest.fn().mockResolvedValue(rowMock),
  deleteByOwner: jest.fn().mockResolvedValue(3),
  findByHash: jest.fn().mockResolvedValue(rowMock),
  findById: jest.fn().mockResolvedValue(rowMock),
  findByUser: jest.fn().mockResolvedValue([rowMock]),
  revoke: jest.fn().mockResolvedValue(rowMock),
  touchLastUsed: jest.fn().mockResolvedValue(1),
  update: jest.fn().mockResolvedValue(rowMock),
};
const now = new Date('2026-12-17T12:00:00.000Z');
const olderThan = new Date('2026-12-17T11:59:00.000Z');

// endregion Mocks

// region Spies

const mapperToDomainSpy = jest.mocked(ApiTokenMapper.toDomain);

// endregion Spies

let setup: ApiTokenRepository;

beforeEach(async () => {
  jest.clearAllMocks();
  mapperToDomainSpy.mockReturnValue(tokenEntityMock as never);
  tokenDatasourceMock.countActive.mockResolvedValue(2);
  tokenDatasourceMock.create.mockResolvedValue(rowMock);
  tokenDatasourceMock.deleteByOwner.mockResolvedValue(3);
  tokenDatasourceMock.findByHash.mockResolvedValue(rowMock);
  tokenDatasourceMock.findById.mockResolvedValue(rowMock);
  tokenDatasourceMock.findByUser.mockResolvedValue([rowMock]);
  tokenDatasourceMock.revoke.mockResolvedValue(rowMock);
  tokenDatasourceMock.touchLastUsed.mockResolvedValue(1);

  const module = await Test.createTestingModule({
    providers: [
      ApiTokenRepository,
      { provide: 'IApiTokenDatasource', useValue: tokenDatasourceMock },
    ],
  }).compile();

  setup = module.get(ApiTokenRepository);
});

const mocks = {
  now,
  olderThan,
  tokenDatasource: tokenDatasourceMock,
  tokenEntity: tokenEntityMock,
};
const spies = { mapper: { toDomain: mapperToDomainSpy } };

export { mocks, setup, spies };
