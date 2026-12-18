import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { AuthenticateApiTokenUseCase } from '@api-token/application/use-case/AuthenticateApiTokenUseCase';
import { ApiTokenScope } from '@api-token/domain/enum';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { ApiTokenAuthService } from './api-token-auth.service';

// region Mocks

const claims = {
  id: 'token-1',
  owner: OwnerType.USER,
  ownerId: 'user-1',
  scope: ApiTokenScope.FINANCE_INBOX_CREATE,
  userId: 'user-1',
};
const families = [
  { archived: false, familyId: 'family-1', name: 'Casa' },
  { archived: true, familyId: 'family-2', name: 'Sítio' },
];
const authenticateApiTokenUseCaseMock = {
  execute: jest.fn().mockResolvedValue(claims),
};
const getUserFamilyAccessUseCaseMock = { execute: jest.fn().mockResolvedValue(families) };

// endregion Mocks

let setup: ApiTokenAuthService;

beforeEach(async () => {
  jest.clearAllMocks();
  authenticateApiTokenUseCaseMock.execute.mockResolvedValue(claims);
  getUserFamilyAccessUseCaseMock.execute.mockResolvedValue(families);

  const module = await Test.createTestingModule({
    providers: [
      ApiTokenAuthService,
      { provide: AuthenticateApiTokenUseCase, useValue: authenticateApiTokenUseCaseMock },
      { provide: GetUserFamilyAccessUseCase, useValue: getUserFamilyAccessUseCaseMock },
    ],
  }).compile();

  setup = module.get(ApiTokenAuthService);
});

const mocks = {
  authenticateApiTokenUseCase: authenticateApiTokenUseCaseMock,
  claims,
  families,
  getUserFamilyAccessUseCase: getUserFamilyAccessUseCaseMock,
};
const spies = {};
const errors = { ForbiddenException, UnauthorizedException };

export { errors, mocks, setup, spies };
