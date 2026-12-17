import { ForbiddenException, UnauthorizedException } from '@nestjs/common';

import { TokenScopeValue } from '@shared/infra/http/decorators/TokenScope';

import { mocks, setup, spies, throwableSetup } from './JwtAuthGuard.mocks';

describe('JwtAuthGuard', () => {
  it('SHOULD let a signed request through WITHOUT a token WHEN the route is public when signed', async () => {
    spies.reflectorGetAllAndOverride.mockReturnValueOnce(false).mockReturnValueOnce(true);
    mocks.switchToHttp.getRequest.mockReturnValueOnce({ headers: {}, query: { sig: 'abc' } });

    await expect(setup().canActivate(mocks.context)).resolves.toBe(true);
    expect(spies.jwtVerify).not.toHaveBeenCalled();
  });

  it('SHOULD still require the token WHEN a public-when-signed route has no signature', async () => {
    spies.reflectorGetAllAndOverride.mockReturnValueOnce(false).mockReturnValueOnce(true);
    mocks.switchToHttp.getRequest.mockReturnValueOnce({ headers: {}, query: {} });

    await expect(setup().canActivate(mocks.context)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('SHOULD return true AND NOT verify token WHEN route is public', async () => {
    spies.reflectorGetAllAndOverride.mockReturnValue(true);

    const guard = setup();
    const result = await guard.canActivate(mocks.context);

    expect(result).toBe(true);
    expect(spies.reflectorGetAllAndOverride).toHaveBeenCalledTimes(1);
    expect(spies.reflectorGetAllAndOverride).toHaveBeenCalledWith(mocks.constants.IS_PUBLIC_KEY, [
      mocks.context.getHandler(),
      mocks.context.getClass(),
    ]);
    expect(spies.jwtVerify).not.toHaveBeenCalled();
  });

  it('SHOULD return true AND attach user to request WHEN token is valid', async () => {
    const guard = setup();
    const result = await guard.canActivate(mocks.context);

    expect(result).toBe(true);
    expect(spies.jwtVerify).toHaveBeenCalledTimes(1);
    expect(spies.jwtVerify).toHaveBeenCalledWith('valid_token');
    expect(mocks.request['user']).toEqual(mocks.user);
  });

  it('SHOULD throw UnauthorizedException WHEN authorization header is missing', async () => {
    mocks.switchToHttp.getRequest.mockReturnValueOnce({ headers: {} });
    const result = await throwableSetup();

    expect(result).toBeInstanceOf(UnauthorizedException);
    expect(spies.jwtVerify).not.toHaveBeenCalled();
  });

  it('SHOULD throw UnauthorizedException WHEN token type is not Bearer', async () => {
    mocks.switchToHttp.getRequest.mockReturnValueOnce({
      headers: { authorization: 'Basic some_token' },
    });

    const result = await throwableSetup();

    expect(result).toBeInstanceOf(UnauthorizedException);
    expect(spies.jwtVerify).not.toHaveBeenCalled();
  });

  it('SHOULD throw UnauthorizedException WHEN token verification fails', async () => {
    spies.jwtVerify.mockRejectedValueOnce(new Error('Invalid token'));

    const result = await throwableSetup();

    expect(result).toBeInstanceOf(UnauthorizedException);
    expect(spies.jwtVerify).toHaveBeenCalledTimes(1);
  });

  it('SHOULD check the token user exists AFTER the token is verified', async () => {
    await setup().canActivate(mocks.context);

    expect(spies.userExists).toHaveBeenCalledWith(mocks.user.id);
  });

  it('SHOULD NOT check the user WHEN the route is public', async () => {
    spies.reflectorGetAllAndOverride.mockReturnValue(true);

    await setup().canActivate(mocks.context);

    expect(spies.userExists).not.toHaveBeenCalled();
  });

  it('SHOULD throw UnauthorizedException WHEN the token user no longer exists', async () => {
    spies.userExists.mockResolvedValueOnce(false);

    expect(await throwableSetup()).toBeInstanceOf(UnauthorizedException);
  });

  it('SHOULD throw UnauthorizedException WHEN the token payload has no user id', async () => {
    spies.jwtVerify.mockResolvedValueOnce({ user: {} } as never);

    expect(await throwableSetup()).toBeInstanceOf(UnauthorizedException);
    expect(spies.userExists).not.toHaveBeenCalled();
  });

  it('SHOULD let a lookup failure surface as a server error, NOT as 401', async () => {
    spies.userExists.mockRejectedValueOnce(new Error('db down'));

    const result = await throwableSetup();

    expect(result).toBeInstanceOf(Error);
    expect(result).not.toBeInstanceOf(UnauthorizedException);
  });
});

describe('scoped API tokens (spec 165 FR 20)', () => {
  const tokenValue = 'lpt_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ';
  const authenticated = {
    id: 'token-id',
    owner: 'USER' as const,
    ownerId: 'user-id',
    scope: 'FINANCE_INBOX_CREATE' as const,
    userId: 'user-id',
  };

  function route(scope?: TokenScopeValue) {
    spies.reflectorGetAllAndOverride
      .mockReset()
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(scope as never);
  }

  beforeEach(() => {
    route('FINANCE_INBOX_CREATE');
    mocks.request.headers = { authorization: `Bearer ${tokenValue}` };
    spies.apiTokenAuth.mockReset().mockResolvedValue(authenticated);
  });

  it('SHOULD authenticate a valid token on a matching @TokenScope route AND set apiToken and user', async () => {
    await expect(setup().canActivate(mocks.context)).resolves.toBe(true);
    expect(spies.apiTokenAuth).toHaveBeenCalledWith(tokenValue);
    expect(spies.jwtVerify).not.toHaveBeenCalled();
    expect(spies.userExists).not.toHaveBeenCalled();
    expect(mocks.request.apiToken).toEqual(authenticated);
    expect(mocks.request.user).toEqual({ id: 'user-id' });
  });

  it('SHOULD throw 401 WHEN the token scope does not match the route scope', async () => {
    route('OTHER_SCOPE' as never);

    expect(await throwableSetup()).toBeInstanceOf(UnauthorizedException);
    expect(mocks.request.user).toBeNull();
    expect(mocks.request.apiToken).toBeUndefined();
  });

  it('SHOULD throw 401 WHEN a token reaches a route without @TokenScope', async () => {
    route(undefined);

    expect(await throwableSetup()).toBeInstanceOf(UnauthorizedException);
    expect(spies.apiTokenAuth).not.toHaveBeenCalled();
  });

  it('SHOULD throw 401 WHEN a normal JWT reaches a @TokenScope route (token-only)', async () => {
    route('FINANCE_INBOX_CREATE');
    mocks.request.headers = { authorization: 'Bearer normal.jwt.token' };

    expect(await throwableSetup()).toBeInstanceOf(UnauthorizedException);
    expect(spies.jwtVerify).not.toHaveBeenCalled();
    expect(spies.apiTokenAuth).not.toHaveBeenCalled();
  });

  it('SHOULD propagate the 401 of a revoked, expired or unknown token', async () => {
    spies.apiTokenAuth.mockReset().mockRejectedValueOnce(new UnauthorizedException());

    expect(await throwableSetup()).toBeInstanceOf(UnauthorizedException);
  });

  it('SHOULD propagate the 403 of a token whose owner is no longer readable', async () => {
    spies.apiTokenAuth.mockReset().mockRejectedValueOnce(new ForbiddenException());

    expect(await throwableSetup()).toBeInstanceOf(ForbiddenException);
  });

  it('SHOULD propagate a server error of the token lookup as NOT 401', async () => {
    spies.apiTokenAuth.mockReset().mockRejectedValueOnce(new Error('db down'));

    const result = await throwableSetup();

    expect(result).toBeInstanceOf(Error);
    expect(result).not.toBeInstanceOf(UnauthorizedException);
  });

  it('SHOULD still reject a request WITHOUT Authorization on a @TokenScope route', async () => {
    mocks.request.headers = {};

    expect(await throwableSetup()).toBeInstanceOf(UnauthorizedException);
    expect(spies.apiTokenAuth).not.toHaveBeenCalled();
  });

  it('SHOULD keep @PublicWhenSigned working with sig AND a @TokenScope route', async () => {
    spies.reflectorGetAllAndOverride
      .mockReset()
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    mocks.switchToHttp.getRequest.mockReturnValueOnce({ headers: {}, query: { sig: 'abc' } });

    await expect(setup().canActivate(mocks.context)).resolves.toBe(true);
    expect(spies.apiTokenAuth).not.toHaveBeenCalled();
  });
});
