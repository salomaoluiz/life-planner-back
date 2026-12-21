import { UnauthorizedException } from '@nestjs/common';

import ApiTokenEntity from '@api-token/domain/entity/ApiTokenEntity';
import { hashTokenValue } from '@api-token/domain/service/ApiTokenRules';
import { ValidationError } from '@shared/domain/error/ValidationError';

import { mocks, setup } from './index.mocks';

function copy(overrides: Partial<ApiTokenEntity>) {
  return new ApiTokenEntity({ ...mocks.token, ...overrides });
}

it('SHOULD authenticate a valid token by its hash, check the user AND return the claims', async () => {
  await expect(setup.execute({ token: mocks.tokenValue })).resolves.toEqual({
    defaultAccountId: null,
    defaultCreditCardId: null,
    id: mocks.token.id,
    owner: mocks.token.owner,
    ownerId: mocks.token.ownerId,
    scope: mocks.token.scope,
    userId: mocks.token.userId,
  });
  expect(mocks.tokenRepository.findTokenByHash).toHaveBeenCalledWith(
    hashTokenValue(mocks.tokenValue),
  );
  expect(mocks.userExistsCheck.execute).toHaveBeenCalledWith('user-1');
});

it('SHOULD touch last_used_at WHEN it is null or older than one minute', async () => {
  await setup.execute({ token: mocks.tokenValue });

  expect(mocks.tokenRepository.touchLastUsed).toHaveBeenCalledWith(
    mocks.token.id,
    mocks.now,
    new Date('2026-12-17T11:59:00.000Z'),
  );

  mocks.tokenRepository.findTokenByHash.mockResolvedValueOnce(
    copy({ lastUsedAt: new Date('2026-12-17T11:58:00.000Z') }),
  );
  await setup.execute({ token: mocks.tokenValue });

  expect(mocks.tokenRepository.touchLastUsed).toHaveBeenCalledTimes(2);
});

it('SHOULD NOT touch last_used_at WHEN it was updated less than one minute ago', async () => {
  mocks.tokenRepository.findTokenByHash.mockResolvedValueOnce(
    copy({ lastUsedAt: new Date('2026-12-17T11:59:30.000Z') }),
  );

  await expect(setup.execute({ token: mocks.tokenValue })).resolves.toMatchObject({
    id: mocks.token.id,
  });
  expect(mocks.tokenRepository.touchLastUsed).not.toHaveBeenCalled();
});

it.each([
  ['unknown token', null],
  ['revoked token', copy({ revokedAt: new Date('2026-12-16T00:00:00.000Z') })],
  ['expired token (past)', copy({ expiresAt: new Date('2026-12-16T00:00:00.000Z') })],
  ['expired token (now)', copy({ expiresAt: mocks.now })],
])('SHOULD answer 401 for an %s without checking the user', async (_label, token) => {
  mocks.tokenRepository.findTokenByHash.mockResolvedValueOnce(token as never);

  await expect(setup.execute({ token: mocks.tokenValue })).rejects.toBeInstanceOf(
    UnauthorizedException,
  );
  expect(mocks.userExistsCheck.execute).not.toHaveBeenCalled();
  expect(mocks.tokenRepository.touchLastUsed).not.toHaveBeenCalled();
});

it('SHOULD answer 401 WHEN the token user no longer exists', async () => {
  mocks.userExistsCheck.execute.mockResolvedValueOnce(false);

  await expect(setup.execute({ token: mocks.tokenValue })).rejects.toBeInstanceOf(
    UnauthorizedException,
  );
  expect(mocks.tokenRepository.touchLastUsed).not.toHaveBeenCalled();
});

it('SHOULD let a lookup failure surface as a server error, NOT as 401', async () => {
  mocks.tokenRepository.findTokenByHash.mockRejectedValueOnce(new Error('db down'));

  const error = await setup.execute({ token: mocks.tokenValue }).catch((caught: unknown) => caught);

  expect(error).toBeInstanceOf(Error);
  expect(error).not.toBeInstanceOf(UnauthorizedException);
});

it('SHOULD reject an empty token', async () => {
  await expect(setup.execute({ token: '' })).rejects.toThrow(ValidationError);
});
