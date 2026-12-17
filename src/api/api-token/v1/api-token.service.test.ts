import { ApiTokenScope } from '@api-token/domain/enum';

import { mocks, setup } from './api-token.service.mocks';

describe('findAll', () => {
  it('SHOULD return the tokens with owner name AND state precedence', async () => {
    const result = await setup.findAll(mocks.userId);

    expect(mocks.listApiTokensUseCase.execute).toHaveBeenCalledWith({ userId: mocks.userId });
    expect(mocks.getUserFamilyAccessUseCase.execute).toHaveBeenCalledWith(mocks.userId);
    expect(mocks.findUserByIdUseCase.execute).toHaveBeenCalledWith({ id: mocks.userId });
    expect(result.items.map(({ id, ownerName, state }) => ({ id, ownerName, state }))).toEqual([
      { id: 'personal-token', ownerName: 'Test User', state: 'ACTIVE' },
      { id: 'family-token', ownerName: 'Casa', state: 'ACTIVE' },
      { id: 'gone-token', ownerName: null, state: 'NO_ACCESS' },
      { id: 'revoked-token', ownerName: 'Test User', state: 'REVOKED' },
      { id: 'expired-token', ownerName: null, state: 'EXPIRED' },
    ]);
  });

  it('SHOULD expose the public fields and ISO dates without the hash or token value', async () => {
    const item = (await setup.findAll(mocks.userId)).items[0];

    expect(item).toEqual({
      createdAt: '2026-12-16T12:00:00.000Z',
      expiresAt: null,
      id: 'personal-token',
      lastUsedAt: null,
      name: 'iPhone Wallet',
      owner: 'USER',
      ownerId: mocks.userId,
      ownerName: 'Test User',
      prefix: 'Ab12',
      scope: ApiTokenScope.FINANCE_INBOX_CREATE,
      state: 'ACTIVE',
    });
    expect(JSON.stringify(item)).not.toContain('a'.repeat(64));
  });

  it('SHOULD return an empty list WHEN there are no tokens', async () => {
    mocks.listApiTokensUseCase.execute.mockResolvedValueOnce([]);

    await expect(setup.findAll(mocks.userId)).resolves.toEqual({ items: [] });
  });
});

describe('create', () => {
  it('SHOULD resolve the access, create the token AND return the item with the raw token', async () => {
    const input = {
      expiresIn: 'NEVER' as const,
      name: 'iPhone Wallet',
      ownerId: mocks.userId,
      scope: ApiTokenScope.FINANCE_INBOX_CREATE,
    };

    const result = await setup.create(mocks.userId, input);

    expect(mocks.createApiTokenUseCase.execute).toHaveBeenCalledWith({
      ...input,
      accessibleOwners: [
        { owner: 'USER', ownerId: mocks.userId },
        { archived: false, owner: 'FAMILY', ownerId: 'family-1' },
      ],
      userId: mocks.userId,
    });
    expect(result).toEqual({
      item: expect.objectContaining({ id: 'personal-token', ownerName: 'Test User' }),
      token: 'lpt_raw',
    });
  });
});

describe('revoke', () => {
  it('SHOULD revoke the token for the calling user', async () => {
    await setup.revoke(mocks.userId, 'personal-token');

    expect(mocks.revokeApiTokenUseCase.execute).toHaveBeenCalledWith({
      id: 'personal-token',
      userId: mocks.userId,
    });
  });
});
