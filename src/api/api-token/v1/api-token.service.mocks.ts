import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { CreateApiTokenUseCase } from '@api-token/application/use-case/CreateApiTokenUseCase';
import { ListApiTokensUseCase } from '@api-token/application/use-case/ListApiTokensUseCase';
import { RevokeApiTokenUseCase } from '@api-token/application/use-case/RevokeApiTokenUseCase';
import { UpdateApiTokenUseCase } from '@api-token/application/use-case/UpdateApiTokenUseCase';
import ApiTokenEntity from '@api-token/domain/entity/ApiTokenEntity';
import { ApiTokenScope } from '@api-token/domain/enum';
import { ApiTokenService } from '@api/api-token/v1/api-token.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetAccountsByIdsUseCase } from '@finance/application/use-case/GetAccountsByIdsUseCase';
import { GetCreditCardByIdUseCase } from '@finance/application/use-case/GetCreditCardByIdUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { FindUserByIdUseCase } from '@user/application/use-case/FindUserByIdUseCase';

// region Mocks

const userId = faker.string.uuid();
const now = new Date('2026-12-17T12:00:00.000Z');
const createdAt = new Date('2026-12-16T12:00:00.000Z');
const base = {
  createdAt,
  defaultAccountId: null,
  defaultCreditCardId: null,
  expiresAt: null,
  id: faker.string.uuid(),
  lastUsedAt: null,
  name: 'iPhone Wallet',
  owner: OwnerType.USER,
  ownerId: userId,
  prefix: 'Ab12',
  revokedAt: null,
  scope: ApiTokenScope.FINANCE_INBOX_CREATE,
  tokenHash: 'a'.repeat(64),
  userId,
};
const personalToken = new ApiTokenEntity({ ...base, id: 'personal-token' });
const familyToken = new ApiTokenEntity({
  ...base,
  id: 'family-token',
  owner: OwnerType.FAMILY,
  ownerId: 'family-1',
});
const goneFamilyToken = new ApiTokenEntity({
  ...base,
  id: 'gone-token',
  owner: OwnerType.FAMILY,
  ownerId: 'family-gone',
});
const revokedToken = new ApiTokenEntity({
  ...base,
  id: 'revoked-token',
  revokedAt: new Date('2026-12-16T13:00:00.000Z'),
});
const expiredToken = new ApiTokenEntity({
  ...base,
  expiresAt: new Date('2026-12-17T11:00:00.000Z'),
  id: 'expired-token',
  owner: OwnerType.FAMILY,
  ownerId: 'family-gone',
});
const tokens = [personalToken, familyToken, goneFamilyToken, revokedToken, expiredToken];
const families = [{ archived: false, familyId: 'family-1', name: 'Casa' }];
const createApiTokenUseCaseMock = {
  execute: jest.fn().mockResolvedValue({ item: personalToken, token: 'lpt_raw' }),
};
const listApiTokensUseCaseMock = { execute: jest.fn().mockResolvedValue(tokens) };
const revokeApiTokenUseCaseMock = { execute: jest.fn().mockResolvedValue(personalToken) };
const getAccountsByIdsUseCaseMock = { execute: jest.fn().mockResolvedValue([]) };
const getCreditCardByIdUseCaseMock = { execute: jest.fn().mockResolvedValue(undefined) };
const updateApiTokenUseCaseMock = { execute: jest.fn().mockResolvedValue(personalToken) };
const getUserFamilyAccessUseCaseMock = { execute: jest.fn().mockResolvedValue(families) };
const findUserByIdUseCaseMock = {
  execute: jest.fn().mockResolvedValue({ id: userId, name: 'Test User' }),
};

// endregion Mocks

let setup: ApiTokenService;

beforeEach(async () => {
  jest.clearAllMocks();
  jest.useFakeTimers().setSystemTime(now);
  createApiTokenUseCaseMock.execute.mockResolvedValue({ item: personalToken, token: 'lpt_raw' });
  listApiTokensUseCaseMock.execute.mockResolvedValue(tokens);
  revokeApiTokenUseCaseMock.execute.mockResolvedValue(personalToken);
  updateApiTokenUseCaseMock.execute.mockResolvedValue(personalToken);
  getAccountsByIdsUseCaseMock.execute.mockResolvedValue([]);
  getCreditCardByIdUseCaseMock.execute.mockResolvedValue(undefined);
  getUserFamilyAccessUseCaseMock.execute.mockResolvedValue(families);
  findUserByIdUseCaseMock.execute.mockResolvedValue({ id: userId, name: 'Test User' });

  const module = await Test.createTestingModule({
    providers: [
      ApiTokenService,
      { provide: CreateApiTokenUseCase, useValue: createApiTokenUseCaseMock },
      { provide: FindUserByIdUseCase, useValue: findUserByIdUseCaseMock },
      { provide: GetAccountsByIdsUseCase, useValue: getAccountsByIdsUseCaseMock },
      { provide: GetCreditCardByIdUseCase, useValue: getCreditCardByIdUseCaseMock },
      { provide: UpdateApiTokenUseCase, useValue: updateApiTokenUseCaseMock },
      { provide: GetUserFamilyAccessUseCase, useValue: getUserFamilyAccessUseCaseMock },
      { provide: ListApiTokensUseCase, useValue: listApiTokensUseCaseMock },
      { provide: RevokeApiTokenUseCase, useValue: revokeApiTokenUseCaseMock },
    ],
  }).compile();

  setup = module.get(ApiTokenService);
});

afterEach(() => jest.useRealTimers());

const mocks = {
  createApiTokenUseCase: createApiTokenUseCaseMock,
  findUserByIdUseCase: findUserByIdUseCaseMock,
  getAccountsByIdsUseCase: getAccountsByIdsUseCaseMock,
  getCreditCardByIdUseCase: getCreditCardByIdUseCaseMock,
  getUserFamilyAccessUseCase: getUserFamilyAccessUseCaseMock,
  listApiTokensUseCase: listApiTokensUseCaseMock,
  now,
  personalToken,
  revokeApiTokenUseCase: revokeApiTokenUseCaseMock,
  tokens,
  updateApiTokenUseCase: updateApiTokenUseCaseMock,
  userId,
};
const spies = {};

export { mocks, setup, spies };
