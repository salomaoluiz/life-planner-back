import {
  FIXED_NOTICES,
  FIXED_NOTICE_ITEMS,
  restoreNotices,
  verifyNotices,
  type Queryable,
} from './notices';

function dbWith(rows: Record<string, unknown>[] = [{ id: 'n' }]) {
  const query = jest.fn(async () => ({ rows }));

  return { db: { query } as Queryable, query };
}

describe('restoreNotices', () => {
  it('SHOULD refuse a user that is not the base user, touching nothing', async () => {
    const { db, query } = dbWith();

    await expect(restoreNotices(db, 'other-user', { userId: 'base-user' })).rejects.toThrow(
      'refused',
    );
    expect(query).not.toHaveBeenCalled();
  });

  it('SHOULD delete only the base user notices and recreate the fixed set', async () => {
    const { db, query } = dbWith();

    await restoreNotices(db, 'base-user', { userId: 'base-user' });

    const calls = query.mock.calls as unknown as [string, unknown[]][];
    expect(calls[0][0]).toContain('DELETE FROM notifications WHERE user_id');
    expect(calls[0][1]).toEqual(['base-user']);
    expect(calls.filter(([text]) => text.includes('INSERT INTO notifications ('))).toHaveLength(
      FIXED_NOTICES,
    );
    expect(calls.every(([, values]) => (values ?? [])[0] !== 'other-user')).toBe(true);
  });
});

describe('verifyNotices', () => {
  it('SHOULD pass on the fixed set', async () => {
    const { db } = dbWith([{ items: FIXED_NOTICE_ITEMS, notices: FIXED_NOTICES }]);

    await expect(verifyNotices(db, 'base-user')).resolves.toBeUndefined();
  });

  it('SHOULD name the drifted counts', async () => {
    const { db } = dbWith([{ items: 700, notices: 31 }]);

    await expect(verifyNotices(db, 'base-user')).rejects.toThrow('notices: expected 4, found 31');
  });
});
