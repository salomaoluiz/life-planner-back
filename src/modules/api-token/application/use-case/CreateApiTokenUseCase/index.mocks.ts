import { Test } from '@nestjs/testing';

import ApiTokenEntityFixture from '@api-token/domain/entity/mocks/ApiTokenEntity.fixture';
import { ApiTokenScope } from '@api-token/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { CreateApiTokenUseCase } from './index';

// region Mocks

const userId = 'user-1';
const tokenMock = new ApiTokenEntityFixture().build();
const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: userId },
  { owner: OwnerType.FAMILY, ownerId: 'family-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'family-archived' },
];
const input = {
  accessibleOwners,
  expiresIn: 'NEVER' as const,
  name: 'iPhone Wallet',
  ownerId: userId,
  scope: ApiTokenScope.FINANCE_INBOX_CREATE,
  userId,
};
const tokenRepositoryMock = {
  countActiveTokensByUser: jest.fn().mockResolvedValue(0),
  createToken: jest.fn().mockResolvedValue(tokenMock),
};

// endregion Mocks

let setup: CreateApiTokenUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  tokenRepositoryMock.countActiveTokensByUser.mockResolvedValue(0);
  tokenRepositoryMock.createToken.mockResolvedValue(tokenMock);

  const module = await Test.createTestingModule({
    providers: [
      CreateApiTokenUseCase,
      { provide: 'IApiTokenRepository', useValue: tokenRepositoryMock },
    ],
  }).compile();

  setup = module.get(CreateApiTokenUseCase);
});

const mocks = {
  accessibleOwners,
  input,
  token: tokenMock,
  tokenRepository: tokenRepositoryMock,
  userId,
};
const spies = {};

export { mocks, setup, spies };
