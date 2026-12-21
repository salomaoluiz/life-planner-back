import { ForbiddenException, UnprocessableEntityException } from '@nestjs/common';

import { ApiTokenScope } from '@api-token/domain/enum';
import { hashTokenValue, prefixOf } from '@api-token/domain/service/ApiTokenRules';
import { ValidationError } from '@shared/domain/error/ValidationError';

import { mocks, setup } from './index.mocks';

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-17T12:00:00.000Z'));
});
afterEach(() => jest.useRealTimers());

describe('create', () => {
  it('SHOULD generate the token once, store only hash + prefix + expiry AND return the raw token', async () => {
    const result = await setup.execute({
      ...mocks.input,
      expiresIn: 'DAYS_90',
      name: '  iPhone  ',
    });

    expect(result.item).toBe(mocks.token);
    expect(result.token).toMatch(/^lpt_[A-Za-z0-9_-]{43}$/);
    expect(mocks.tokenRepository.countActiveTokensByUser).toHaveBeenCalledWith(
      mocks.userId,
      new Date('2026-12-17T12:00:00.000Z'),
    );
    expect(mocks.tokenRepository.createToken).toHaveBeenCalledWith({
      defaultAccountId: null,
      defaultCreditCardId: null,
      expiresAt: new Date('2027-03-17T12:00:00.000Z'),
      name: 'iPhone',
      owner: 'USER',
      ownerId: mocks.userId,
      prefix: prefixOf(result.token),
      scope: ApiTokenScope.FINANCE_INBOX_CREATE,
      tokenHash: hashTokenValue(result.token),
      userId: mocks.userId,
    });
    expect(mocks.tokenRepository.createToken.mock.calls[0][0].tokenHash).not.toContain(
      result.token,
    );
  });

  it('SHOULD target a readable family AND use NEVER as a null expiry', async () => {
    await setup.execute({ ...mocks.input, expiresIn: 'NEVER', ownerId: 'family-1' });

    expect(mocks.tokenRepository.createToken).toHaveBeenCalledWith(
      expect.objectContaining({ expiresAt: null, owner: 'FAMILY', ownerId: 'family-1' }),
    );
  });

  it('SHOULD refuse an unreadable owner with 403', async () => {
    await expect(setup.execute({ ...mocks.input, ownerId: 'someone-else' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(mocks.tokenRepository.createToken).not.toHaveBeenCalled();
  });

  it('SHOULD refuse an archived family with 422 OWNER_ARCHIVED', async () => {
    const error = await setup
      .execute({ ...mocks.input, ownerId: 'family-archived' })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect((error as UnprocessableEntityException).getResponse()).toMatchObject({
      code: 'OWNER_ARCHIVED',
      statusCode: 422,
    });
    expect(mocks.tokenRepository.createToken).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a 11th active token with 422 TOKEN_LIMIT', async () => {
    mocks.tokenRepository.countActiveTokensByUser.mockResolvedValueOnce(10);

    const error = await setup.execute(mocks.input).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect((error as UnprocessableEntityException).getResponse()).toMatchObject({
      code: 'TOKEN_LIMIT',
      statusCode: 422,
    });
    expect(mocks.tokenRepository.createToken).not.toHaveBeenCalled();
  });

  it.each([
    ['an empty name', { ...mocks.input, name: '   ' }],
    ['a name over 60 characters', { ...mocks.input, name: 'x'.repeat(61) }],
    ['an unknown scope', { ...mocks.input, scope: 'OTHER' }],
    ['an unknown expiry', { ...mocks.input, expiresIn: 'SOON' }],
  ])('SHOULD reject %s', async (_label, input) => {
    await expect(setup.execute(input as never)).rejects.toThrow(ValidationError);
  });
});
