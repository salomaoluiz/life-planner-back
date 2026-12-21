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
      defaultAccountId: null,
      defaultCreditCardId: null,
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

describe('default destination (spec 166)', () => {
  const owned = { owner: 'USER', ownerId: mocks.userId, status: 'ACTIVE' };

  it('SHOULD accept an active account of the token owner on create', async () => {
    mocks.getAccountsByIdsUseCase.execute.mockResolvedValue([owned]);

    await setup.create(mocks.userId, {
      defaultAccountId: 'account-1',
      expiresIn: 'NEVER',
      name: 'Wallet',
      ownerId: mocks.userId,
      scope: ApiTokenScope.FINANCE_INBOX_CREATE,
    });

    expect(mocks.createApiTokenUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ defaultAccountId: 'account-1' }),
    );
  });

  it('SHOULD refuse an account of another owner with 422 DEFAULT_DESTINATION_INVALID', async () => {
    mocks.getAccountsByIdsUseCase.execute.mockResolvedValue([
      { ...owned, owner: 'FAMILY', ownerId: 'family-1' },
    ]);

    await expect(
      setup.create(mocks.userId, {
        defaultAccountId: 'account-1',
        expiresIn: 'NEVER',
        name: 'Wallet',
        ownerId: mocks.userId,
        scope: ApiTokenScope.FINANCE_INBOX_CREATE,
      }),
    ).rejects.toMatchObject({ response: { code: 'DEFAULT_DESTINATION_INVALID' } });
    expect(mocks.createApiTokenUseCase.execute).not.toHaveBeenCalled();
  });

  it('SHOULD refuse an archived card on update', async () => {
    mocks.getCreditCardByIdUseCase.execute.mockResolvedValue({ ...owned, status: 'ARCHIVED' });

    await expect(
      setup.update(mocks.userId, 'personal-token', { defaultCreditCardId: 'card-1' }),
    ).rejects.toMatchObject({ response: { code: 'DEFAULT_DESTINATION_INVALID' } });
    expect(mocks.updateApiTokenUseCase.execute).not.toHaveBeenCalled();
  });

  it('SHOULD update the name only without reading finance', async () => {
    await setup.update(mocks.userId, 'personal-token', { name: 'New' });

    expect(mocks.getAccountsByIdsUseCase.execute).not.toHaveBeenCalled();
    expect(mocks.updateApiTokenUseCase.execute).toHaveBeenCalledWith({
      id: 'personal-token',
      name: 'New',
      userId: mocks.userId,
    });
  });
});
