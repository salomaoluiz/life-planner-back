import { Test } from '@nestjs/testing';

import ApiTokenEntity from '@api-token/domain/entity/ApiTokenEntity';
import ApiTokenEntityFixture from '@api-token/domain/entity/mocks/ApiTokenEntity.fixture';
import { USER_EXISTS_CHECK } from '@shared/infra/http/guards/types';

import { AuthenticateApiTokenUseCase } from './index';

// region Mocks

const now = new Date('2026-12-17T12:00:00.000Z');
const tokenValue = 'lpt_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ';
const baseToken = new ApiTokenEntityFixture().build();
const tokenMock = new ApiTokenEntity({
  ...baseToken,
  expiresAt: null,
  lastUsedAt: null,
  revokedAt: null,
  userId: 'user-1',
});
const tokenRepositoryMock = {
  findTokenByHash: jest.fn().mockResolvedValue(tokenMock),
  touchLastUsed: jest.fn().mockResolvedValue(undefined),
};
const userExistsCheckMock = { execute: jest.fn().mockResolvedValue(true) };

// endregion Mocks

let setup: AuthenticateApiTokenUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  jest.useFakeTimers().setSystemTime(now);
  tokenRepositoryMock.findTokenByHash.mockResolvedValue(tokenMock);
  tokenRepositoryMock.touchLastUsed.mockResolvedValue(undefined);
  userExistsCheckMock.execute.mockResolvedValue(true);

  const module = await Test.createTestingModule({
    providers: [
      AuthenticateApiTokenUseCase,
      { provide: 'IApiTokenRepository', useValue: tokenRepositoryMock },
      { provide: USER_EXISTS_CHECK, useValue: userExistsCheckMock },
    ],
  }).compile();

  setup = module.get(AuthenticateApiTokenUseCase);
});

afterEach(() => jest.useRealTimers());

const mocks = {
  now,
  token: tokenMock,
  tokenRepository: tokenRepositoryMock,
  tokenValue,
  userExistsCheck: userExistsCheckMock,
};
const spies = {};

export { mocks, setup, spies };
