import { Test } from '@nestjs/testing';

import ApiTokenEntityFixture from '@api-token/domain/entity/mocks/ApiTokenEntity.fixture';

import { RevokeApiTokenUseCase } from './index';

// region Mocks

const tokenMock = new ApiTokenEntityFixture().build();
const tokenRepositoryMock = { revokeToken: jest.fn().mockResolvedValue(tokenMock) };

// endregion Mocks

let setup: RevokeApiTokenUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  tokenRepositoryMock.revokeToken.mockResolvedValue(tokenMock);

  const module = await Test.createTestingModule({
    providers: [
      RevokeApiTokenUseCase,
      { provide: 'IApiTokenRepository', useValue: tokenRepositoryMock },
    ],
  }).compile();

  setup = module.get(RevokeApiTokenUseCase);
});

const mocks = { token: tokenMock, tokenRepository: tokenRepositoryMock };
const spies = {};

export { mocks, setup, spies };
