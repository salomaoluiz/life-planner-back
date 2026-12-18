import ApiTokenEntity from './index';
import { mocks, setup } from './index.mocks';

describe('ApiTokenEntity', () => {
  it('SHOULD create an instance of ApiTokenEntity with correct properties', () => {
    const result = setup();

    expect(result).toBeInstanceOf(ApiTokenEntity);
    expect(result).toEqual(mocks.params);
  });

  it('SHOULD default the optional timestamps to null WHEN they are not given', () => {
    const result = setup({
      createdAt: mocks.params.createdAt,
      id: mocks.params.id,
      name: mocks.params.name,
      owner: mocks.params.owner,
      ownerId: mocks.params.ownerId,
      prefix: mocks.params.prefix,
      scope: mocks.params.scope,
      tokenHash: mocks.params.tokenHash,
      userId: mocks.params.userId,
    });

    expect(result.expiresAt).toBeNull();
    expect(result.lastUsedAt).toBeNull();
    expect(result.revokedAt).toBeNull();
  });
});
