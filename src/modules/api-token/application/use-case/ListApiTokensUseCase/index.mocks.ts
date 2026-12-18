import { Test } from '@nestjs/testing';

import ApiTokenEntityFixture from '@api-token/domain/entity/mocks/ApiTokenEntity.fixture';

import { ListApiTokensUseCase } from './index';

// region Mocks

const tokenMock = new ApiTokenEntityFixture().build();
const tokenRepositoryMock = { findTokensByUser: jest.fn().mockResolvedValue([tokenMock]) };

// endregion Mocks

let setup: ListApiTokensUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  tokenRepositoryMock.findTokensByUser.mockResolvedValue([tokenMock]);

  const module = await Test.createTestingModule({
    providers: [
      ListApiTokensUseCase,
      { provide: 'IApiTokenRepository', useValue: tokenRepositoryMock },
    ],
  }).compile();

  setup = module.get(ListApiTokensUseCase);
});

const mocks = { token: tokenMock, tokenRepository: tokenRepositoryMock };
const spies = {};

export { mocks, setup, spies };
