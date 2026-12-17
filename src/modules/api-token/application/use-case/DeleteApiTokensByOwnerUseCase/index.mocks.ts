import { Test } from '@nestjs/testing';

import { DeleteApiTokensByOwnerUseCase } from './index';

// region Mocks

const tokenRepositoryMock = { deleteTokensByOwner: jest.fn().mockResolvedValue(2) };

// endregion Mocks

let setup: DeleteApiTokensByOwnerUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  tokenRepositoryMock.deleteTokensByOwner.mockResolvedValue(2);

  const module = await Test.createTestingModule({
    providers: [
      DeleteApiTokensByOwnerUseCase,
      { provide: 'IApiTokenRepository', useValue: tokenRepositoryMock },
    ],
  }).compile();

  setup = module.get(DeleteApiTokensByOwnerUseCase);
});

const mocks = { tokenRepository: tokenRepositoryMock };
const spies = {};

export { mocks, setup, spies };
