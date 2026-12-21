import { mocks, setup, spies } from './index.mocks';

describe('reads', () => {
  it('SHOULD count active tokens (not revoked, not expired)', async () => {
    await expect(setup.countActive('user-1', mocks.now)).resolves.toBe(2);
    expect(spies.count).toHaveBeenCalledWith({
      where: {
        OR: [{ expires_at: null }, { expires_at: { gt: mocks.now } }],
        revoked_at: null,
        user_id: 'user-1',
      },
    });
  });

  it('SHOULD read one token by hash AND by id', async () => {
    await expect(setup.findByHash('hash')).resolves.toEqual(mocks.row);
    await expect(setup.findById('token-1')).resolves.toEqual(mocks.row);
    expect(spies.findUnique).toHaveBeenNthCalledWith(1, { where: { token_hash: 'hash' } });
    expect(spies.findUnique).toHaveBeenNthCalledWith(2, { where: { id: 'token-1' } });
  });

  it('SHOULD list the tokens of a user newest first then by id', async () => {
    await expect(setup.findByUser('user-1')).resolves.toEqual([mocks.row]);
    expect(spies.findMany).toHaveBeenCalledWith({
      orderBy: [{ created_at: 'desc' }, { id: 'asc' }],
      where: { user_id: 'user-1' },
    });
  });
});

describe('writes', () => {
  it('SHOULD create a token with snake_case columns', async () => {
    const params = {
      expires_at: null,
      name: 'iPhone Wallet',
      owner: 'USER' as const,
      owner_id: 'user-1',
      prefix: 'Ab12',
      scope: 'FINANCE_INBOX_CREATE' as const,
      token_hash: 'a'.repeat(64),
      user_id: 'user-1',
    };

    await expect(setup.create(params)).resolves.toEqual(mocks.row);
    expect(spies.create).toHaveBeenCalledWith({ data: params });
  });

  it('SHOULD delete every token targeting an owner AND return the count', async () => {
    await expect(setup.deleteByOwner('FAMILY', 'family-1')).resolves.toBe(3);
    expect(spies.deleteMany).toHaveBeenCalledWith({
      where: { owner: 'FAMILY', owner_id: 'family-1' },
    });
  });

  it('SHOULD revoke only the token of that user', async () => {
    await expect(setup.revoke('token-1', 'user-1', mocks.now)).resolves.toMatchObject({
      revoked_at: mocks.now,
    });
    expect(spies.findFirst).toHaveBeenCalledWith({
      where: { id: 'token-1', user_id: 'user-1' },
    });
    expect(spies.update).toHaveBeenCalledWith({
      data: { revoked_at: mocks.now },
      where: { id: 'token-1' },
    });
  });

  it('SHOULD return an already revoked token unchanged AND null for another user or a missing token', async () => {
    const revoked = { ...mocks.row, revoked_at: new Date('2026-12-01T00:00:00.000Z') };

    spies.findFirst.mockResolvedValueOnce(revoked);

    await expect(setup.revoke('token-1', 'user-1', mocks.now)).resolves.toBe(revoked);
    expect(spies.update).not.toHaveBeenCalled();

    spies.findFirst.mockResolvedValueOnce(null);

    await expect(setup.revoke('token-1', 'other', mocks.now)).resolves.toBeNull();
  });

  it('SHOULD touch last_used_at only when null or older than the cutoff', async () => {
    const olderThan = new Date('2026-12-17T11:59:00.000Z');

    await expect(setup.touchLastUsed('token-1', mocks.now, olderThan)).resolves.toBe(1);
    expect(spies.updateMany).toHaveBeenCalledWith({
      data: { last_used_at: mocks.now },
      where: {
        id: 'token-1',
        OR: [{ last_used_at: null }, { last_used_at: { lt: olderThan } }],
      },
    });
  });
});

describe('update (spec 166)', () => {
  it('SHOULD update only an active token of that user', async () => {
    await setup.update('token-1', 'user-1', { default_account_id: 'account-1', name: 'New' });

    expect(spies.findFirst).toHaveBeenCalledWith({
      where: { id: 'token-1', revoked_at: null, user_id: 'user-1' },
    });
    expect(spies.update).toHaveBeenCalledWith({
      data: { default_account_id: 'account-1', name: 'New' },
      where: { id: 'token-1' },
    });
  });

  it('SHOULD return null WHEN the token is missing, revoked or foreign', async () => {
    spies.findFirst.mockResolvedValueOnce(null);

    await expect(setup.update('token-1', 'user-2', { name: 'New' })).resolves.toBeNull();
    expect(spies.update).not.toHaveBeenCalled();
  });
});
