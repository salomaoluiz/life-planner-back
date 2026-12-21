import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import ApiTokenEntityFixture from '@api-token/domain/entity/mocks/ApiTokenEntity.fixture';

import { UpdateApiTokenUseCase } from './index';

// region Mocks

const tokenMock = new ApiTokenEntityFixture().build();
const tokenRepositoryMock = {
  updateToken: jest.fn().mockResolvedValue(tokenMock),
};

// endregion Mocks

let setup: UpdateApiTokenUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  tokenRepositoryMock.updateToken.mockResolvedValue(tokenMock);

  const module = await Test.createTestingModule({
    providers: [
      UpdateApiTokenUseCase,
      { provide: 'IApiTokenRepository', useValue: tokenRepositoryMock },
    ],
  }).compile();

  setup = module.get(UpdateApiTokenUseCase);
});

const mocks = {
  notFound: NotFoundException,
  token: tokenMock,
  tokenRepository: tokenRepositoryMock,
};
const spies = {};

export { mocks, setup, spies };
