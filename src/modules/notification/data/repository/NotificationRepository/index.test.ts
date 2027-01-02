import { NotificationRepository } from './index';

const datasource = {
  applyResends: jest.fn(),
  cleanup: jest.fn(),
  confirmDeliveries: jest.fn(),
  create: jest.fn(),
  deleteByUser: jest.fn(),
  deleteNotice: jest.fn(),
  findCommentItemsByComment: jest.fn(),
  findDeliveriesByIds: jest.fn(),
  findDueResends: jest.fn(),
  findExistingKeys: jest.fn(),
  findKeys: jest.fn(),
  findLatestCommentItem: jest.fn(),
  findPage: jest.fn(),
  findPendingDeliveries: jest.fn(),
  findSentTickets: jest.fn(),
  getUnreadStats: jest.fn(),
  markAllRead: jest.fn(),
  markRead: jest.fn(),
  removeFamilyItems: jest.fn(),
  updateCommentNotice: jest.fn(),
  updateDeliveries: jest.fn(),
};
const setup = new NotificationRepository(datasource as never);
const row = {
  _count: { items: 0 },
  body: 'b',
  created_at: new Date('2026-11-23T11:00:00Z'),
  id: 'n-1',
  items: [],
  kind: 'SUMMARY',
  local_date: new Date('2026-11-23T00:00:00Z'),
  read_at: null,
  title: 't',
  user_id: 'user-1',
};
const now = new Date('2026-11-23T11:00:00Z');

beforeEach(() => jest.clearAllMocks());

it('SHOULD write the items as rows with calendar dates AND map the created notice', async () => {
  datasource.create.mockResolvedValue(row);

  const created = await setup.create(
    {
      body: 'b',
      items: [
        {
          dedupeKey: 'k',
          dueDate: '2026-11-23',
          module: 'STOCK',
          owner: 'USER' as never,
          ownerId: 'user-1',
          position: 0,
          route: '/r',
          snapshot: { description: 'x' },
          sourceId: 's',
          state: 'DUE_TODAY',
          type: 'STOCK_EXPIRING',
        },
      ],
      kind: 'SUMMARY',
      localDate: '2026-11-23',
      pushAt: now,
      title: 't',
      userId: 'user-1',
    },
    true,
  );

  expect(created.id).toBe('n-1');
  expect(datasource.create).toHaveBeenCalledWith(
    expect.objectContaining({
      items: [
        expect.objectContaining({
          dedupe_key: 'k',
          due_date: new Date('2026-11-23T00:00:00.000Z'),
        }),
      ],
      push_at: now,
      summary_done: true,
    }),
  );
});

it('SHOULD read pages, keys, deliveries, tickets and stats', async () => {
  datasource.findPage.mockResolvedValue([row]);
  datasource.findKeys.mockResolvedValue(['a', 'a', 'b']);
  datasource.findPendingDeliveries.mockResolvedValue([]);
  datasource.findSentTickets.mockResolvedValue([{ device_id: 'd', id: 'del', ticket_id: 't' }]);
  datasource.getUnreadStats.mockResolvedValue({
    count: 2,
    last_created_at: now,
    last_read_at: null,
  });

  expect(await setup.findPage({ limit: 21, userId: 'user-1' })).toHaveLength(1);
  expect([...(await setup.findKeys('user-1', '2026-11-23'))]).toEqual(['a', 'b']);
  expect(await setup.findPendingDeliveries(now, 10)).toEqual([]);
  expect(await setup.findSentTickets(now, now, 10)).toEqual([
    { deliveryId: 'del', deviceId: 'd', ticketId: 't' },
  ]);
  expect(await setup.getUnreadStats('user-1')).toEqual({
    count: 2,
    lastCreatedAt: now,
    lastReadAt: null,
  });
});

it("SHOULD answer whether the notice was the user's AND forward the other writes", async () => {
  datasource.markRead.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
  datasource.cleanup.mockResolvedValue({ deliveries: 1, notices: 2 });

  expect(await setup.markRead('user-1', 'n', now)).toBe(true);
  expect(await setup.markRead('user-1', 'other', now)).toBe(false);
  await setup.markAllRead('user-1', now, now);
  await setup.removeFamilyItems('user-1', 'f1');
  await setup.removeFamilyItemsForAll('f1');
  await setup.updateDeliveries([{ attempts: 1, id: 'del', nextAttemptAt: now, status: 'PENDING' }]);

  expect(await setup.cleanup(now, now)).toEqual({ deliveries: 1, notices: 2 });
  expect(datasource.removeFamilyItems).toHaveBeenNthCalledWith(1, 'user-1', 'f1');
  expect(datasource.removeFamilyItems).toHaveBeenNthCalledWith(2, undefined, 'f1');
  expect(datasource.updateDeliveries).toHaveBeenCalledWith([
    expect.objectContaining({ attempts: 1, id: 'del', next_attempt_at: now, status: 'PENDING' }),
  ]);
});

it('SHOULD forward the account purge', async () => {
  datasource.deleteByUser.mockResolvedValue(3);

  expect(await setup.deleteByUser('user-1')).toBe(3);
});

it('SHOULD split the acks into parallel id and time lists for the datasource (spec 131)', async () => {
  datasource.confirmDeliveries.mockResolvedValue(2);

  expect(
    await setup.confirmDeliveries(
      [
        { deliveryId: 'a', receivedAt: now },
        { deliveryId: 'b', receivedAt: now },
      ],
      now,
    ),
  ).toBe(2);
  expect(datasource.confirmDeliveries).toHaveBeenCalledWith(['a', 'b'], [now, now], now);
});

describe('resends (spec 131)', () => {
  const resendRow = {
    id: 'del-1',
    local_date: '2026-11-23',
    quiet_end_minute: 360,
    quiet_start_minute: 1380,
    resend_count: 1,
    stop: false,
    time_zone: 'Europe/Lisbon',
  };
  const context = {
    attempts: 0,
    device: {
      id: 'dev-1',
      provider: 'WEB_PUSH',
      token: 'https://push.example.com/x',
      web_auth: 'a',
      web_p256dh: 'p',
    },
    device_id: 'dev-1',
    id: 'del-1',
    notification: { ...row, items: [] },
  };

  it('SHOULD join each due resend with the notice context AND the preferences', async () => {
    datasource.findDueResends.mockResolvedValue([resendRow]);
    datasource.findDeliveriesByIds.mockResolvedValue([context]);

    const [candidate] = await setup.findDueResends(now, 1000);

    expect(datasource.findDeliveriesByIds).toHaveBeenCalledWith(['del-1']);
    expect(candidate).toMatchObject({
      localDate: '2026-11-23',
      quietEndMinute: 360,
      quietStartMinute: 1380,
      resendCount: 1,
      stop: false,
      timeZone: 'Europe/Lisbon',
    });
    expect(candidate.delivery).toMatchObject({
      id: 'del-1',
      notificationId: 'n-1',
      provider: 'WEB_PUSH',
    });
  });

  it('SHOULD use the default preferences WHEN the user has no row AND skip a delivery that vanished', async () => {
    datasource.findDueResends.mockResolvedValue([
      { ...resendRow, quiet_end_minute: null, quiet_start_minute: null, time_zone: null },
      { ...resendRow, id: 'gone' },
    ]);
    datasource.findDeliveriesByIds.mockResolvedValue([context]);

    const candidates = await setup.findDueResends(now, 1000);

    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({
      quietEndMinute: 420,
      quietStartMinute: 1320,
      timeZone: 'America/Sao_Paulo',
    });
  });

  it('SHOULD not read contexts WHEN nothing is due', async () => {
    datasource.findDueResends.mockResolvedValue([]);

    expect(await setup.findDueResends(now, 1000)).toEqual([]);
    expect(datasource.findDeliveriesByIds).not.toHaveBeenCalled();
  });

  it('SHOULD forward the batch as parallel lists', async () => {
    await setup.applyResends(
      [
        { id: 'a', nextAttemptAt: now, resendCount: 1, sent: true },
        { id: 'b', nextAttemptAt: now, resendCount: 3, sent: false },
      ],
      now,
    );

    expect(datasource.applyResends).toHaveBeenCalledWith(
      ['a', 'b'],
      [1, 3],
      [now, now],
      [true, false],
      now,
    );
  });
});

it('SHOULD answer the existing keys as a set (spec 157)', async () => {
  datasource.findExistingKeys.mockResolvedValue(['a', 'a']);

  expect([...(await setup.findExistingKeys('user-1', ['a', 'b']))]).toEqual(['a']);
  expect(datasource.findExistingKeys).toHaveBeenCalledWith('user-1', ['a', 'b']);
});

describe('comment notices (spec 190)', () => {
  function item(pushAt: string) {
    return {
      dedupe_key: `ROUTINE_COMMENT:t1:2026-12-23:u1:${pushAt}`,
      notification_id: 'n1',
      snapshot: { commentIds: ['c1', 'c2'], count: 2, mentioned: true },
      user_id: 'u1',
    };
  }

  it('SHOULD read the window start from the dedupe key AND tell a pending notice from a sent one', async () => {
    datasource.findLatestCommentItem.mockResolvedValue(item('2026-12-23T17:04:00.000Z'));
    const pending = await setup.findLatestCommentNotice(
      'u1',
      't1',
      '2026-12-23',
      new Date('2026-12-23T17:00:00.000Z'),
    );

    expect(datasource.findLatestCommentItem).toHaveBeenCalledWith(
      'u1',
      'ROUTINE_COMMENT:t1:2026-12-23:u1:',
    );
    expect(pending).toMatchObject({
      commentIds: ['c1', 'c2'],
      count: 2,
      mentioned: true,
      notificationId: 'n1',
      pending: true,
      pushAt: new Date('2026-12-23T17:04:00.000Z'),
    });

    const sent = await setup.findLatestCommentNotice(
      'u1',
      't1',
      '2026-12-23',
      new Date('2026-12-23T18:00:00.000Z'),
    );

    expect(sent?.pending).toBe(false);

    datasource.findLatestCommentItem.mockResolvedValue(null);
    expect(await setup.findLatestCommentNotice('u1', 't1', '2026-12-23', now)).toBeNull();
  });

  it('SHOULD list only the pending notices of a comment, update one AND delete one', async () => {
    datasource.findCommentItemsByComment.mockResolvedValue([
      item('2026-12-23T17:04:00.000Z'),
      item('2026-12-23T10:00:00.000Z'),
    ]);

    expect(
      await setup.findPendingCommentNotices('c1', new Date('2026-12-23T17:00:00.000Z')),
    ).toHaveLength(1);

    await setup.updateCommentNotice('n1', {
      body: 'b',
      snapshot: { description: 'd' },
      title: 't',
    });
    expect(datasource.updateCommentNotice).toHaveBeenCalledWith('n1', {
      body: 'b',
      snapshot: { description: 'd' },
      title: 't',
    });

    await setup.deleteNotice('n1');
    expect(datasource.deleteNotice).toHaveBeenCalledWith('n1');
  });
});
