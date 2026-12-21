import { ApiTokenScope } from '@api-token/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup } from './index.mocks';

describe('reads', () => {
  it('SHOULD count active tokens AND list the tokens of a user mapped to entities', async () => {
    await expect(setup.countActiveTokensByUser('user-1', mocks.now)).resolves.toBe(2);
    expect(mocks.tokenDatasource.countActive).toHaveBeenCalledWith('user-1', mocks.now);

    await expect(setup.findTokensByUser('user-1')).resolves.toEqual([mocks.tokenEntity]);
    expect(mocks.tokenDatasource.findByUser).toHaveBeenCalledWith('user-1');
  });

  it('SHOULD find by hash and id, or return undefined when missing', async () => {
    await expect(setup.findTokenByHash('hash')).resolves.toBe(mocks.tokenEntity);
    await expect(setup.findTokenById('token-1')).resolves.toBe(mocks.tokenEntity);
    expect(mocks.tokenDatasource.findByHash).toHaveBeenCalledWith('hash');
    expect(mocks.tokenDatasource.findById).toHaveBeenCalledWith('token-1');

    mocks.tokenDatasource.findByHash.mockResolvedValueOnce(null);
    mocks.tokenDatasource.findById.mockResolvedValueOnce(null);

    await expect(setup.findTokenByHash('missing')).resolves.toBeUndefined();
    await expect(setup.findTokenById('missing')).resolves.toBeUndefined();
  });
});

describe('writes', () => {
  it('SHOULD create a token with snake_case fields AND return the mapped entity', async () => {
    await expect(
      setup.createToken({
        expiresAt: null,
        name: 'iPhone Wallet',
        owner: OwnerType.USER,
        ownerId: 'user-1',
        prefix: 'Ab12',
        scope: ApiTokenScope.FINANCE_INBOX_CREATE,
        tokenHash: 'hash',
        userId: 'user-1',
      }),
    ).resolves.toBe(mocks.tokenEntity);
    expect(mocks.tokenDatasource.create).toHaveBeenCalledWith({
      default_account_id: null,
      default_credit_card_id: null,
      expires_at: null,
      name: 'iPhone Wallet',
      owner: OwnerType.USER,
      owner_id: 'user-1',
      prefix: 'Ab12',
      scope: ApiTokenScope.FINANCE_INBOX_CREATE,
      token_hash: 'hash',
      user_id: 'user-1',
    });
  });

  it('SHOULD delete tokens by owner AND return the count', async () => {
    await expect(setup.deleteTokensByOwner(OwnerType.FAMILY, 'family-1')).resolves.toBe(3);
    expect(mocks.tokenDatasource.deleteByOwner).toHaveBeenCalledWith('FAMILY', 'family-1');
  });

  it('SHOULD revoke a token or return undefined when it is not found', async () => {
    await expect(setup.revokeToken('token-1', 'user-1', mocks.now)).resolves.toBe(
      mocks.tokenEntity,
    );
    expect(mocks.tokenDatasource.revoke).toHaveBeenCalledWith('token-1', 'user-1', mocks.now);

    mocks.tokenDatasource.revoke.mockResolvedValueOnce(null);

    await expect(setup.revokeToken('token-2', 'user-1', mocks.now)).resolves.toBeUndefined();
  });

  it('SHOULD touch last_used_at through the datasource', async () => {
    await setup.touchLastUsed('token-1', mocks.now, mocks.olderThan);

    expect(mocks.tokenDatasource.touchLastUsed).toHaveBeenCalledWith(
      'token-1',
      mocks.now,
      mocks.olderThan,
    );
  });
});

describe('updateToken (spec 166)', () => {
  it('SHOULD map the camelCase params to the datasource AND return the entity or undefined', async () => {
    await expect(
      setup.updateToken('token-1', 'user-1', { defaultCreditCardId: 'card-1', name: 'New' }),
    ).resolves.toBe(mocks.tokenEntity);
    expect(mocks.tokenDatasource.update).toHaveBeenCalledWith('token-1', 'user-1', {
      default_account_id: undefined,
      default_credit_card_id: 'card-1',
      name: 'New',
    });

    mocks.tokenDatasource.update.mockResolvedValueOnce(null);

    await expect(setup.updateToken('token-2', 'user-1', {})).resolves.toBeUndefined();
  });
});
