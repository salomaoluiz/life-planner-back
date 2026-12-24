import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { defaultPreferences } from '@notification/domain/entity/NotificationPreferences';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { LogLevel } from '@shared/infra/logger/types';

import { NotificationTickService } from './notification-tick.service';

const mocks = {
  access: { execute: jest.fn() },
  checkReceipts: { execute: jest.fn() },
  cleanup: { execute: jest.fn() },
  cleanupSwap: { execute: jest.fn() },
  createReminder: { execute: jest.fn() },
  createReport: { execute: jest.fn() },
  createSummary: { execute: jest.fn() },
  createUrgent: { execute: jest.fn() },
  dropStale: { execute: jest.fn() },
  filterOpen: { execute: jest.fn() },
  finance: { collect: jest.fn() },
  financeInbox: { collect: jest.fn() },
  findDue: { execute: jest.fn() },
  findUsers: { execute: jest.fn() },
  investmentReview: { collect: jest.fn() },
  logger: { log: jest.fn() },
  marketData: { collect: jest.fn() },
  resend: { execute: jest.fn() },
  routineNotice: { collect: jest.fn() },
  routineReminders: { candidateUserIds: jest.fn(), remind: jest.fn() },
  routineReport: { collect: jest.fn() },
  routineTurnAlerts: { alertsFor: jest.fn() },
  sendPending: { execute: jest.fn() },
  stock: { collect: jest.fn() },
  travel: { collect: jest.fn() },
  travelClosing: { collect: jest.fn() },
  travelFxAlert: { collect: jest.fn() },
  travelReminders: { candidateUserIds: jest.fn(), remind: jest.fn() },
};
function setup() {
  return new NotificationTickService(
    mocks.checkReceipts as never,
    mocks.cleanup as never,
    mocks.createReminder as never,
    mocks.createReport as never,
    mocks.createSummary as never,
    mocks.createUrgent as never,
    mocks.cleanupSwap as never,
    mocks.dropStale as never,
    mocks.filterOpen as never,
    mocks.financeInbox as never,
    mocks.finance as never,
    mocks.findDue as never,
    mocks.findUsers as never,
    mocks.access as never,
    mocks.investmentReview as never,
    mocks.logger,
    mocks.marketData as never,
    mocks.resend as never,
    mocks.routineNotice as never,
    mocks.routineReminders as never,
    mocks.routineReport as never,
    mocks.routineTurnAlerts as never,
    mocks.sendPending as never,
    mocks.stock as never,
    mocks.travelClosing as never,
    mocks.travelFxAlert as never,
    mocks.travel as never,
    mocks.travelReminders as never,
  );
}
const now = new Date('2026-11-23T11:00:00Z'); // 08:00 in São Paulo
function item(
  sourceId: string,
  overrides: Partial<NotificationItemInput> = {},
): NotificationItemInput {
  return {
    dueDate: '2026-11-23',
    module: 'STOCK',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    route: '/r',
    snapshot: { description: sourceId },
    sourceId,
    state: 'DUE_TODAY',
    type: 'STOCK_EXPIRING',
    ...overrides,
  };
}
function user(userId: string, overrides: Record<string, unknown> = {}) {
  return {
    disabledFamilyIds: new Set<string>(),
    preferences: defaultPreferences(userId),
    summaryDue: true,
    urgentDue: false,
    ...overrides,
  };
}

beforeEach(() => {
  jest.resetAllMocks();
  mocks.access.execute.mockResolvedValue([]);
  mocks.findDue.execute.mockResolvedValue({ hasMore: false, users: [] });
  mocks.stock.collect.mockResolvedValue([]);
  mocks.financeInbox.collect.mockResolvedValue([]);
  mocks.finance.collect.mockResolvedValue([]);
  mocks.marketData.collect.mockResolvedValue([]);
  mocks.investmentReview.collect.mockResolvedValue([]);
  mocks.travel.collect.mockResolvedValue([]);
  mocks.travelFxAlert.collect.mockResolvedValue([]);
  mocks.travelClosing.collect.mockResolvedValue([]);
  mocks.travelReminders.candidateUserIds.mockResolvedValue([]);
  mocks.travelReminders.remind.mockResolvedValue([]);
  mocks.routineNotice.collect.mockResolvedValue([]);
  mocks.routineReport.collect.mockResolvedValue([]);
  mocks.createReport.execute.mockResolvedValue(0);
  mocks.routineReminders.candidateUserIds.mockResolvedValue([]);
  mocks.routineReminders.remind.mockResolvedValue([]);
  mocks.routineTurnAlerts.alertsFor.mockResolvedValue(new Map());
  mocks.findUsers.execute.mockResolvedValue([]);
  mocks.createReminder.execute.mockResolvedValue(0);
  mocks.createSummary.execute.mockResolvedValue({ id: 'n-1' });
  mocks.createUrgent.execute.mockResolvedValue(1);
  mocks.sendPending.execute.mockResolvedValue({});
  mocks.resend.execute.mockResolvedValue({});
  mocks.checkReceipts.execute.mockResolvedValue({});
  mocks.cleanup.execute.mockResolvedValue({});
  mocks.cleanupSwap.execute.mockResolvedValue(0);
  mocks.dropStale.execute.mockResolvedValue(0);
  mocks.filterOpen.execute.mockResolvedValue([]);
});

describe('market data notices (spec 132)', () => {
  const warning = item('BRAPI_RESERVED:2026-11', {
    module: 'INVESTMENT',
    type: 'MARKET_DATA_SOURCE',
  });

  it('SHOULD leave a data source warning out of the daily summary', async () => {
    mocks.findDue.execute.mockResolvedValue({ hasMore: false, users: [user('user-1')] });
    mocks.marketData.collect.mockResolvedValue([warning]);
    mocks.stock.collect.mockResolvedValue([item('mine')]);

    await setup().run(now);

    expect(mocks.createSummary.execute).toHaveBeenCalledWith(
      expect.objectContaining({ items: [expect.objectContaining({ sourceId: 'mine' })] }),
    );
  });

  it('SHOULD offer the warning as an urgent candidate', async () => {
    mocks.findDue.execute.mockResolvedValue({
      hasMore: false,
      users: [user('user-1', { summaryDue: false, urgentDue: true })],
    });
    mocks.marketData.collect.mockResolvedValue([warning]);

    await setup().run(now);

    expect(mocks.createUrgent.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        candidates: [expect.objectContaining({ type: 'MARKET_DATA_SOURCE' })],
      }),
    );
  });

  it('SHOULD drop the warning of a user who turned the type off', async () => {
    mocks.findDue.execute.mockResolvedValue({
      hasMore: false,
      users: [
        user('user-1', {
          preferences: {
            ...defaultPreferences('user-1'),
            disabledTypes: ['MARKET_DATA_SOURCE'],
          },
          summaryDue: false,
          urgentDue: true,
        }),
      ],
    });
    mocks.marketData.collect.mockResolvedValue([warning]);

    await setup().run(now);

    expect(mocks.createUrgent.execute).toHaveBeenCalledWith(
      expect.objectContaining({ candidates: [] }),
    );
  });
});

describe('runSummaries', () => {
  it("SHOULD collect once for the user's own owner AND create the summary with the filtered items", async () => {
    mocks.findDue.execute.mockResolvedValue({ hasMore: false, users: [user('user-1')] });
    mocks.stock.collect.mockResolvedValue([item('mine'), item('stranger', { ownerId: 'user-2' })]);

    expect(await setup().runSummaries(now)).toEqual({ created: 1, failedUsers: 0, users: 1 });

    expect(mocks.stock.collect).toHaveBeenCalledWith({
      disabledTypesByUser: { 'user-1': ['ROUTINE_REPORT'] },
      localDate: '2026-11-23',
      locales: { 'user-1': 'pt-BR' },
      localMinutes: { 'user-1': 480 },
      mode: 'summary',
      now,
      ownerNames: {},
      owners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
      ownersByUser: { 'user-1': [{ owner: OwnerType.USER, ownerId: 'user-1' }] },
      timeZones: { 'user-1': 'America/Sao_Paulo' },
      userIds: ['user-1'],
    });
    expect(mocks.createSummary.execute).toHaveBeenCalledWith({
      items: [expect.objectContaining({ sourceId: 'mine' })],
      now,
      preferences: expect.objectContaining({ userId: 'user-1' }),
    });
  });

  it('SHOULD send the ROUTINE_REPORT items to their own notices AND keep them out of the summary (spec 183)', async () => {
    const on = { ...defaultPreferences('user-1'), disabledTypes: [] };

    mocks.findDue.execute.mockResolvedValue({
      hasMore: false,
      users: [user('user-1', { preferences: on })],
    });
    mocks.stock.collect.mockResolvedValue([item('mine')]);
    mocks.routineReport.collect.mockResolvedValue([
      item('user-1:WEEK:2026-11-16', {
        module: 'ROUTINE',
        type: 'ROUTINE_REPORT',
        userIds: ['user-1'],
      }),
    ]);
    mocks.createReport.execute.mockResolvedValue(1);

    expect(await setup().runSummaries(now)).toEqual({ created: 2, failedUsers: 0, users: 1 });
    expect(mocks.createReport.execute).toHaveBeenCalledWith({
      items: [expect.objectContaining({ type: 'ROUTINE_REPORT' })],
      now,
      preferences: expect.objectContaining({ userId: 'user-1' }),
    });
    expect(mocks.createSummary.execute).toHaveBeenCalledWith(
      expect.objectContaining({ items: [expect.objectContaining({ sourceId: 'mine' })] }),
    );
  });

  it('SHOULD drop a ROUTINE_REPORT item of a user that has the type off AND ask the collector with the disabled types (spec 183)', async () => {
    const preferences = {
      ...defaultPreferences('user-1'),
      disabledTypes: ['ROUTINE_REPORT' as const],
    };

    mocks.findDue.execute.mockResolvedValue({
      hasMore: false,
      users: [user('user-1', { preferences })],
    });
    mocks.routineReport.collect.mockResolvedValue([
      item('x', { module: 'ROUTINE', type: 'ROUTINE_REPORT', userIds: ['user-1'] }),
    ]);

    await setup().runSummaries(now);

    expect(mocks.routineReport.collect).toHaveBeenCalledWith(
      expect.objectContaining({ disabledTypesByUser: { 'user-1': ['ROUTINE_REPORT'] } }),
    );
    expect(mocks.createReport.execute).toHaveBeenCalledWith(expect.objectContaining({ items: [] }));
  });

  it('SHOULD skip users that are not due for the summary', async () => {
    mocks.findDue.execute.mockResolvedValue({
      hasMore: false,
      users: [user('user-1', { summaryDue: false, urgentDue: true })],
    });

    expect(await setup().runSummaries(now)).toEqual({ created: 0, failedUsers: 0, users: 0 });
    expect(mocks.createSummary.execute).not.toHaveBeenCalled();
  });

  it('SHOULD read each module ONCE for two users that share a family AND give each their own notice', async () => {
    mocks.findDue.execute.mockResolvedValue({
      hasMore: false,
      users: [user('user-1'), user('user-2')],
    });
    mocks.access.execute.mockResolvedValue([
      { archived: false, familyId: 'family-1', name: 'Casa Exemplo' },
    ]);
    mocks.stock.collect.mockResolvedValue([
      item('shared', { owner: OwnerType.FAMILY, ownerId: 'family-1' }),
    ]);

    await setup().runSummaries(now);

    expect(mocks.stock.collect).toHaveBeenCalledTimes(1);
    expect(mocks.stock.collect).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerNames: { 'family-1': 'Casa Exemplo' },
        owners: expect.arrayContaining([
          { owner: OwnerType.USER, ownerId: 'user-1' },
          { owner: OwnerType.USER, ownerId: 'user-2' },
          { owner: OwnerType.FAMILY, ownerId: 'family-1' },
        ]),
      }),
    );
    expect(mocks.createSummary.execute).toHaveBeenCalledTimes(2);
    mocks.createSummary.execute.mock.calls.forEach(([call]) => expect(call.items).toHaveLength(1));
  });

  it('SHOULD leave out archived families AND the families the user turned off, only for that user', async () => {
    mocks.findDue.execute.mockResolvedValue({
      hasMore: false,
      users: [user('user-1', { disabledFamilyIds: new Set(['family-1']) }), user('user-2')],
    });
    mocks.access.execute.mockResolvedValue([
      { archived: false, familyId: 'family-1', name: 'Casa' },
      { archived: true, familyId: 'family-old', name: 'Antiga' },
    ]);
    mocks.stock.collect.mockResolvedValue([
      item('family-item', { owner: OwnerType.FAMILY, ownerId: 'family-1' }),
      item('archived-item', { owner: OwnerType.FAMILY, ownerId: 'family-old' }),
    ]);

    await setup().runSummaries(now);

    const [first, second] = mocks.createSummary.execute.mock.calls.map(([call]) =>
      call.items.map((entry: NotificationItemInput) => entry.sourceId),
    );

    expect(first).toEqual([]);
    expect(second).toEqual(['family-item']);
    expect(mocks.stock.collect.mock.calls[0][0].owners).not.toContainEqual({
      owner: OwnerType.FAMILY,
      ownerId: 'family-old',
    });
  });

  it("SHOULD apply the user's lead days AND enabled types", async () => {
    const preferences = {
      ...defaultPreferences('user-1'),
      disabledTypes: ['FINANCE_INVOICE_DUE' as const],
      invoiceLeadDays: 5,
    };
    mocks.findDue.execute.mockResolvedValue({
      hasMore: false,
      users: [user('user-1', { preferences })],
    });
    mocks.finance.collect.mockResolvedValue([
      item('bill-in-2', {
        dueDate: '2026-11-25',
        module: 'FINANCE',
        state: 'UPCOMING',
        type: 'FINANCE_BILL_DUE',
      }),
      item('bill-in-4', {
        dueDate: '2026-11-27',
        module: 'FINANCE',
        state: 'UPCOMING',
        type: 'FINANCE_BILL_DUE',
      }),
      item('invoice', {
        dueDate: '2026-11-24',
        module: 'FINANCE',
        state: 'UPCOMING',
        type: 'FINANCE_INVOICE_DUE',
      }),
    ]);

    await setup().runSummaries(now);

    expect(
      mocks.createSummary.execute.mock.calls[0][0].items.map(
        (entry: NotificationItemInput) => entry.sourceId,
      ),
    ).toEqual(['bill-in-2']);
  });

  it('SHOULD page through the due users until the last page', async () => {
    mocks.findDue.execute
      .mockResolvedValueOnce({ hasMore: true, lastUserId: 'user-1', users: [user('user-1')] })
      .mockResolvedValueOnce({ hasMore: false, users: [user('user-2')] });

    expect((await setup().runSummaries(now)).users).toBe(2);
    expect(mocks.findDue.execute).toHaveBeenNthCalledWith(2, {
      afterUserId: 'user-1',
      limit: 200,
      now,
    });
  });

  it('SHOULD count users as failed WITHOUT creating anything WHEN a collector fails (they wait for the next tick)', async () => {
    mocks.findDue.execute.mockResolvedValue({ hasMore: false, users: [user('user-1')] });
    mocks.stock.collect.mockRejectedValue(new Error('db down'));

    expect(await setup().runSummaries(now)).toEqual({ created: 0, failedUsers: 1, users: 1 });
    expect(mocks.createSummary.execute).not.toHaveBeenCalled();
    expect(mocks.logger.log).toHaveBeenCalledWith(
      LogLevel.ERROR,
      'Notification collector failed',
      expect.objectContaining({ error: 'db down' }),
    );
  });

  it('SHOULD keep going WHEN one user fails to be written', async () => {
    mocks.findDue.execute.mockResolvedValue({
      hasMore: false,
      users: [user('user-1'), user('user-2')],
    });
    mocks.createSummary.execute
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(null);

    expect(await setup().runSummaries(now)).toEqual({ created: 0, failedUsers: 1, users: 2 });
  });

  it('SHOULD log a failure that is not an Error as unknown', async () => {
    mocks.findDue.execute.mockResolvedValue({ hasMore: false, users: [user('user-1')] });
    mocks.createSummary.execute.mockRejectedValue('weird');

    await setup().runSummaries(now);

    expect(mocks.logger.log).toHaveBeenCalledWith(
      LogLevel.ERROR,
      'Notification user failed',
      expect.objectContaining({ error: 'unknown' }),
    );
  });
});

describe('runUrgent', () => {
  it('SHOULD create urgent notices only for users whose summary of the day already exists', async () => {
    mocks.findDue.execute.mockResolvedValue({
      hasMore: false,
      users: [
        user('user-1', { summaryDue: false, urgentDue: true }),
        user('user-2', { summaryDue: true, urgentDue: true }),
      ],
    });
    mocks.stock.collect.mockResolvedValue([item('today')]);

    expect(await setup().runUrgent(now)).toEqual({ created: 1, failedUsers: 0, users: 1 });
    expect(mocks.createUrgent.execute).toHaveBeenCalledWith({
      candidates: [expect.objectContaining({ sourceId: 'today' })],
      now,
      preferences: expect.objectContaining({ userId: 'user-1' }),
    });
  });
});

describe('preview', () => {
  const preferences = defaultPreferences('user-1');

  it('SHOULD return the items the summary would have NOW, creating nothing', async () => {
    mocks.stock.collect.mockResolvedValue([item('mine'), item('stranger', { ownerId: 'user-2' })]);

    const items = await setup().preview(preferences, new Set(), now);

    expect(items.map((entry) => entry.sourceId)).toEqual(['mine']);
    expect(mocks.createSummary.execute).not.toHaveBeenCalled();
    expect(mocks.createUrgent.execute).not.toHaveBeenCalled();
  });

  it('SHOULD surface a collector failure instead of answering empty', async () => {
    mocks.finance.collect.mockRejectedValue(new Error('db down'));

    await expect(setup().preview(preferences, new Set(), now)).rejects.toThrow('db down');
  });
});

describe('run', () => {
  it('SHOULD run the six steps, the resends between deliveries and receipts (spec 131)', async () => {
    const order: string[] = [];
    mocks.sendPending.execute.mockImplementation(async () => order.push('deliveries'));
    mocks.resend.execute.mockImplementation(async () => order.push('resends'));
    mocks.checkReceipts.execute.mockImplementation(async () => order.push('receipts'));

    await setup().run(new Date('2026-11-23T04:00:00Z'));

    expect(order).toEqual(['deliveries', 'resends', 'receipts']);
    expect(mocks.resend.execute).toHaveBeenCalledWith({ now: new Date('2026-11-23T04:00:00Z') });

    expect(mocks.sendPending.execute).toHaveBeenCalledWith({
      now: new Date('2026-11-23T04:00:00Z'),
    });
    expect(mocks.checkReceipts.execute).toHaveBeenCalledTimes(1);
    expect(mocks.cleanup.execute).toHaveBeenCalledTimes(1);
  });

  it('SHOULD isolate the steps: a failure never stops the others AND the first error is rethrown', async () => {
    mocks.findDue.execute.mockRejectedValue(new Error('first'));
    mocks.resend.execute.mockRejectedValue(new Error('resend'));
    mocks.checkReceipts.execute.mockRejectedValue(new Error('second'));

    await expect(setup().run(now)).rejects.toThrow('first');

    expect(mocks.sendPending.execute).toHaveBeenCalledTimes(1);
    expect(mocks.logger.log).toHaveBeenCalledWith(
      LogLevel.ERROR,
      'Notification tick step failed',
      expect.objectContaining({ step: 'resends' }),
    );
    expect(mocks.logger.log).toHaveBeenCalledWith(
      LogLevel.ERROR,
      'Notification tick step failed',
      expect.objectContaining({ step: 'receipts' }),
    );
  });

  it('SHOULD log a thrown value that is not an Error as unknown', async () => {
    mocks.sendPending.execute.mockRejectedValue('weird');

    await expect(setup().run(now)).rejects.toBe('weird');
    expect(mocks.logger.log).toHaveBeenCalledWith(
      LogLevel.ERROR,
      'Notification tick step failed',
      expect.objectContaining({ error: 'unknown' }),
    );
  });

  it('SHOULD clean up only on the first tick after 03:00 UTC of each day', async () => {
    const service = setup();

    await service.run(new Date('2026-11-23T02:45:00Z'));
    await service.run(new Date('2026-11-23T03:00:00Z'));
    await service.run(new Date('2026-11-23T03:15:00Z'));
    await service.run(new Date('2026-11-24T03:00:00Z'));

    expect(mocks.cleanup.execute).toHaveBeenCalledTimes(2);
  });

  it('SHOULD try the cleanup again on the next tick WHEN it failed', async () => {
    const service = setup();
    mocks.cleanup.execute.mockRejectedValueOnce(new Error('db'));

    await expect(service.run(new Date('2026-11-23T03:00:00Z'))).rejects.toThrow('db');
    await service.run(new Date('2026-11-23T03:15:00Z'));

    expect(mocks.cleanup.execute).toHaveBeenCalledTimes(2);
  });
});

describe('swap requests (spec 177)', () => {
  it('SHOULD drop the stale request pushes BEFORE the deliveries, asking the routine module for the open ids', async () => {
    const order: string[] = [];

    mocks.dropStale.execute.mockImplementation(
      async (input: { openIds: (ids: string[]) => Promise<string[]> }) => {
        order.push('staleSwap');
        await input.openIds(['r1', 'r2']);
      },
    );
    mocks.sendPending.execute.mockImplementation(async () => order.push('deliveries'));
    mocks.filterOpen.execute.mockResolvedValue(['r1']);

    await setup().run(now);

    expect(order).toEqual(['staleSwap', 'deliveries']);
    expect(mocks.filterOpen.execute).toHaveBeenCalledWith({ ids: ['r1', 'r2'], now });
  });

  it('SHOULD isolate the staleSwap step: a failure never stops the deliveries', async () => {
    mocks.dropStale.execute.mockRejectedValue(new Error('db'));

    await expect(setup().run(now)).rejects.toThrow('db');

    expect(mocks.sendPending.execute).toHaveBeenCalledTimes(1);
    expect(mocks.logger.log).toHaveBeenCalledWith(
      LogLevel.ERROR,
      'Notification tick step failed',
      expect.objectContaining({ step: 'staleSwap' }),
    );
  });

  it('SHOULD clean up the resolved swap requests with the daily cleanup AND report the count', async () => {
    mocks.cleanup.execute.mockResolvedValue({ deliveries: 1, notices: 2 });
    mocks.cleanupSwap.execute.mockResolvedValue(5);

    await setup().run(new Date('2026-11-23T03:00:00Z'));

    expect(mocks.cleanupSwap.execute).toHaveBeenCalledWith({
      now: new Date('2026-11-23T03:00:00Z'),
    });
    expect(mocks.logger.log).toHaveBeenCalledWith(
      LogLevel.INFO,
      'Notification tick step done',
      expect.objectContaining({
        result: { deliveries: 1, notices: 2, swapRequests: 5 },
        step: 'cleanup',
      }),
    );
  });

  it('SHOULD keep ROUTINE_SWAP out of the summary AND out of the urgent candidates of the tick', async () => {
    const swap = item('r1:REQUEST', { module: 'ROUTINE', type: 'ROUTINE_SWAP' });

    mocks.findDue.execute.mockResolvedValue({
      hasMore: false,
      users: [user('user-1', { summaryDue: true })],
    });
    mocks.stock.collect.mockResolvedValue([swap, item('mine')]);

    await setup().run(now);

    expect(mocks.createSummary.execute).toHaveBeenCalledWith(
      expect.objectContaining({ items: [expect.objectContaining({ sourceId: 'mine' })] }),
    );

    mocks.createUrgent.execute.mockClear();
    mocks.findDue.execute.mockResolvedValue({
      hasMore: false,
      users: [user('user-1', { summaryDue: false, urgentDue: true })],
    });
    await setup().run(now);

    expect(mocks.createUrgent.execute).toHaveBeenCalledWith(
      expect.objectContaining({ candidates: [expect.objectContaining({ sourceId: 'mine' })] }),
    );
  });
});

describe('investment review notices (spec 141)', () => {
  const review = item('asset-1', { module: 'INVESTMENT', type: 'INVESTMENT_REVIEW_DUE' });

  it('SHOULD put a due review in the daily summary', async () => {
    mocks.findDue.execute.mockResolvedValue({ hasMore: false, users: [user('user-1')] });
    mocks.investmentReview.collect.mockResolvedValue([review]);

    await setup().run(now);

    expect(mocks.createSummary.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [expect.objectContaining({ type: 'INVESTMENT_REVIEW_DUE' })],
      }),
    );
  });

  it('SHOULD never offer a review as an urgent candidate', async () => {
    mocks.findDue.execute.mockResolvedValue({
      hasMore: false,
      users: [user('user-1', { summaryDue: false, urgentDue: true })],
    });
    mocks.investmentReview.collect.mockResolvedValue([review]);

    await setup().run(now);

    expect(mocks.createUrgent.execute).toHaveBeenCalledWith(
      expect.objectContaining({ candidates: [] }),
    );
  });

  it('SHOULD drop the review of a user who turned the type off', async () => {
    mocks.findDue.execute.mockResolvedValue({
      hasMore: false,
      users: [
        user('user-1', {
          preferences: {
            ...defaultPreferences('user-1'),
            disabledTypes: ['INVESTMENT_REVIEW_DUE'],
          },
        }),
      ],
    });
    mocks.investmentReview.collect.mockResolvedValue([review]);

    await setup().run(now);

    expect(mocks.createSummary.execute).toHaveBeenCalledWith(
      expect.objectContaining({ items: [] }),
    );
  });
});

describe('finance inbox notices (spec 165 FR 36)', () => {
  const inboxItem = item('USER:user-1', {
    module: 'FINANCE',
    route: '/financial/inbox',
    snapshot: { count: 3, description: 'To record' },
    type: 'FINANCE_INBOX',
  });

  it('SHOULD put the open items line in the daily summary', async () => {
    mocks.findDue.execute.mockResolvedValue({ hasMore: false, users: [user('user-1')] });
    mocks.financeInbox.collect.mockResolvedValue([inboxItem]);

    await setup().run(now);

    expect(mocks.financeInbox.collect).toHaveBeenCalledWith(
      expect.objectContaining({ localDate: '2026-11-23', mode: 'summary' }),
    );
    expect(mocks.createSummary.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [expect.objectContaining({ type: 'FINANCE_INBOX' })],
      }),
    );
  });

  it('SHOULD drop the line WHEN the user turned FINANCE_INBOX off (acceptance 16)', async () => {
    mocks.findDue.execute.mockResolvedValue({
      hasMore: false,
      users: [
        user('user-1', {
          preferences: {
            ...defaultPreferences('user-1'),
            disabledTypes: ['FINANCE_INBOX'],
          },
        }),
      ],
    });
    mocks.financeInbox.collect.mockResolvedValue([inboxItem]);

    await setup().run(now);

    expect(mocks.createSummary.execute).toHaveBeenCalledWith(
      expect.objectContaining({ items: [] }),
    );
  });

  it('SHOULD never offer the inbox as an urgent candidate', async () => {
    mocks.findDue.execute.mockResolvedValue({
      hasMore: false,
      users: [user('user-1', { summaryDue: false, urgentDue: true })],
    });
    mocks.financeInbox.collect.mockResolvedValue([inboxItem]);

    await setup().run(now);

    expect(mocks.createUrgent.execute).toHaveBeenCalledWith(
      expect.objectContaining({ candidates: [] }),
    );
  });
});

describe('travel notices (spec 157)', () => {
  function travel(type: NotificationItemInput['type'], extra: Partial<NotificationItemInput> = {}) {
    return item(`trip:${type}`, { module: 'TRAVEL', type, ...extra });
  }

  it('SHOULD ask the collector with the users, the mode and the local minute', async () => {
    mocks.findDue.execute.mockResolvedValue({ hasMore: false, users: [user('user-1')] });

    await setup().run(now);

    expect(mocks.travel.collect).toHaveBeenCalledWith(
      expect.objectContaining({
        localMinutes: { 'user-1': 480 },
        mode: 'summary',
        userIds: ['user-1'],
      }),
    );
  });

  it('SHOULD keep the urgent travel types out of the summary and give the other lines to listed users only', async () => {
    mocks.findDue.execute.mockResolvedValue({ hasMore: false, users: [user('user-1')] });
    mocks.travel.collect.mockResolvedValue([
      travel('TRAVEL_STATUS', { userIds: ['user-1'] }),
      travel('TRAVEL_PREPARATION', { userIds: ['user-2'] }),
      travel('TRAVEL_BUDGET', { userIds: ['user-1'] }),
    ]);

    await setup().run(now);

    expect(mocks.createSummary.execute).toHaveBeenCalledWith(
      expect.objectContaining({ items: [expect.objectContaining({ type: 'TRAVEL_STATUS' })] }),
    );
  });

  it('SHOULD offer only the urgent travel types as urgent candidates', async () => {
    mocks.findDue.execute.mockResolvedValue({
      hasMore: false,
      users: [user('user-1', { summaryDue: false, urgentDue: true })],
    });
    mocks.travel.collect.mockResolvedValue([
      travel('TRAVEL_BOOKING', { userIds: ['user-1'] }),
      travel('TRAVEL_BUDGET', { userIds: ['user-1'] }),
    ]);

    await setup().run(now);

    expect(mocks.createUrgent.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        candidates: [expect.objectContaining({ type: 'TRAVEL_BUDGET' })],
      }),
    );
  });

  it('SHOULD skip the daily expenses notice when the local time is inside the quiet hours', async () => {
    const lateNight = new Date('2026-11-24T02:00:00Z'); // 23:00 in São Paulo
    mocks.findDue.execute.mockResolvedValue({
      hasMore: false,
      users: [user('user-1', { summaryDue: false, urgentDue: true })],
    });
    mocks.travel.collect.mockResolvedValue([
      travel('TRAVEL_DAY_EXPENSES', { dueDate: '2026-11-23', userIds: ['user-1'] }),
    ]);

    await setup().run(lateNight);

    expect(mocks.createUrgent.execute).toHaveBeenCalledWith(
      expect.objectContaining({ candidates: [] }),
    );
  });
});

describe('reminders step (spec 157 FR 9, 10, 12)', () => {
  const reminderNow = new Date('2027-02-10T20:12:00Z');

  function reminder(
    fireAt: string,
    overrides: { anticipated?: boolean; eventAt?: string; type?: string } = {},
  ) {
    return {
      anticipated: overrides.anticipated ?? false,
      fireAt: new Date(fireAt),
      item: item('b1:START:FLIGHT_3H:20:10', {
        module: 'TRAVEL',
        snapshot: {
          description: 'TAP 123',
          eventAt: overrides.eventAt ?? '2027-02-10T23:10:00.000Z',
        },
        type: 'TRAVEL_BOOKING',
      }),
      userId: 'user-1',
    };
  }

  beforeEach(() => {
    mocks.travelReminders.candidateUserIds.mockResolvedValue(['user-1']);
    mocks.findUsers.execute.mockResolvedValue([
      { disabledFamilyIds: new Set<string>(), preferences: defaultPreferences('user-1') },
    ]);
    mocks.createReminder.execute.mockResolvedValue(1);
  });

  it('SHOULD create a reminder whose fire instant is inside the last 60 minutes', async () => {
    mocks.travelReminders.remind.mockResolvedValue([reminder('2027-02-10T20:10:00Z')]);

    const result = await setup().runReminders(reminderNow);

    expect(result).toEqual({ created: 1, failedUsers: 0, users: 1 });
    expect(mocks.createReminder.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        reminders: [expect.objectContaining({ sourceId: 'b1:START:FLIGHT_3H:20:10' })],
      }),
    );
  });

  it('SHOULD drop a reminder missed by more than 60 minutes, a future one and one whose event passed', async () => {
    mocks.travelReminders.remind.mockResolvedValue([
      reminder('2027-02-10T18:00:00Z'),
      reminder('2027-02-10T21:00:00Z'),
      reminder('2027-02-10T20:10:00Z', { eventAt: '2027-02-10T20:11:00.000Z' }),
    ]);

    await setup().runReminders(reminderNow);

    expect(mocks.createReminder.execute).toHaveBeenCalledWith(
      expect.objectContaining({ reminders: [] }),
    );
  });

  it('SHOULD create an anticipated reminder at once even when its instant is older than 60 minutes', async () => {
    mocks.travelReminders.remind.mockResolvedValue([
      reminder('2027-02-10T10:00:00Z', { anticipated: true }),
    ]);

    await setup().runReminders(reminderNow);

    expect(mocks.createReminder.execute).toHaveBeenCalledWith(
      expect.objectContaining({ reminders: [expect.anything()] }),
    );
  });

  it('SHOULD drop the reminder of a type the user turned off or an owner the user does not read', async () => {
    mocks.findUsers.execute.mockResolvedValue([
      {
        disabledFamilyIds: new Set<string>(),
        preferences: { ...defaultPreferences('user-1'), disabledTypes: ['TRAVEL_BOOKING'] },
      },
    ]);
    mocks.travelReminders.remind.mockResolvedValue([reminder('2027-02-10T20:10:00Z')]);

    await setup().runReminders(reminderNow);

    expect(mocks.createReminder.execute).toHaveBeenCalledWith(
      expect.objectContaining({ reminders: [] }),
    );
  });

  it('SHOULD count a failing user and keep going', async () => {
    mocks.travelReminders.remind.mockResolvedValue([reminder('2027-02-10T20:10:00Z')]);
    mocks.createReminder.execute.mockRejectedValue(new Error('db'));

    await expect(setup().runReminders(reminderNow)).resolves.toEqual({
      created: 0,
      failedUsers: 1,
      users: 1,
    });
  });

  it('SHOULD read nothing when no user has a candidate trip', async () => {
    mocks.travelReminders.candidateUserIds.mockResolvedValue([]);

    await expect(setup().runReminders(reminderNow)).resolves.toEqual({
      created: 0,
      failedUsers: 0,
      users: 0,
    });
    expect(mocks.findUsers.execute).not.toHaveBeenCalled();
  });
});

describe('routine notices (spec 180)', () => {
  const reminderNow = new Date('2026-12-24T22:05:00Z'); // 19:05 in Sao Paulo

  function routineItem(overrides: Partial<NotificationItemInput> = {}): NotificationItemInput {
    return item('task-1:19:00', {
      module: 'ROUTINE',
      owner: OwnerType.USER,
      snapshot: { description: 'Regar', taskName: 'Regar' },
      type: 'ROUTINE_REMINDER',
      userIds: ['user-1'],
      ...overrides,
    });
  }
  function routineReminder(fireAt: string, overrides: Partial<NotificationItemInput> = {}) {
    return {
      anticipated: false,
      fireAt: new Date(fireAt),
      item: routineItem(overrides),
      userId: 'user-1',
    };
  }

  beforeEach(() => {
    mocks.findUsers.execute.mockResolvedValue([
      { disabledFamilyIds: new Set<string>(), preferences: defaultPreferences('user-1') },
    ]);
    mocks.createReminder.execute.mockResolvedValue(1);
  });

  it('SHOULD accept a routine reminder that carries no eventAt (it fires AT its time)', async () => {
    mocks.routineReminders.candidateUserIds.mockResolvedValue(['user-1']);
    mocks.routineReminders.remind.mockResolvedValue([routineReminder('2026-12-24T22:00:00Z')]);

    await expect(setup().runReminders(reminderNow)).resolves.toEqual({
      created: 1,
      failedUsers: 0,
      users: 1,
    });
    expect(mocks.createReminder.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        reminders: [expect.objectContaining({ sourceId: 'task-1:19:00' })],
      }),
    );
  });

  it('SHOULD drop a routine reminder older than 60 minutes and the one of a disabled type', async () => {
    mocks.routineReminders.candidateUserIds.mockResolvedValue(['user-1']);
    mocks.routineReminders.remind.mockResolvedValue([routineReminder('2026-12-24T20:00:00Z')]);

    await setup().runReminders(reminderNow);
    expect(mocks.createReminder.execute).toHaveBeenCalledWith(
      expect.objectContaining({ reminders: [] }),
    );

    mocks.findUsers.execute.mockResolvedValue([
      {
        disabledFamilyIds: new Set<string>(),
        preferences: { ...defaultPreferences('user-1'), disabledTypes: ['ROUTINE_REMINDER'] },
      },
    ]);
    mocks.routineReminders.remind.mockResolvedValue([routineReminder('2026-12-24T22:00:00Z')]);
    await setup().runReminders(reminderNow);
    expect(mocks.createReminder.execute).toHaveBeenLastCalledWith(
      expect.objectContaining({ reminders: [] }),
    );
  });

  it('SHOULD run both sources, merge the candidates and keep going when one source throws', async () => {
    mocks.travelReminders.candidateUserIds.mockResolvedValue(['user-2']);
    mocks.routineReminders.candidateUserIds.mockResolvedValue(['user-1', 'user-2']);
    mocks.travelReminders.remind.mockRejectedValue(new Error('travel down'));
    mocks.routineReminders.remind.mockResolvedValue([routineReminder('2026-12-24T22:00:00Z')]);

    await expect(setup().runReminders(reminderNow)).rejects.toThrow('travel down');

    expect(mocks.findUsers.execute).toHaveBeenCalledWith({ userIds: ['user-2', 'user-1'] });
    expect(mocks.routineReminders.remind).toHaveBeenCalledTimes(1);
    expect(mocks.createReminder.execute).toHaveBeenCalledWith(
      expect.objectContaining({ reminders: [expect.anything()] }),
    );
  });

  it('SHOULD give the collector the owners, time zones, locales and the instant of each user', async () => {
    mocks.findDue.execute.mockResolvedValue({ hasMore: false, users: [user('user-1')] });

    await setup().run(now);

    expect(mocks.routineNotice.collect).toHaveBeenCalledWith(
      expect.objectContaining({
        locales: { 'user-1': 'pt-BR' },
        mode: 'summary',
        now,
        ownersByUser: { 'user-1': [{ owner: 'USER', ownerId: 'user-1' }] },
        timeZones: { 'user-1': 'America/Sao_Paulo' },
      }),
    );
  });

  it('SHOULD keep the reminder and alert types out of the summary and the day lines out of the urgent step', async () => {
    const day = routineItem({ sourceId: 'TODAY', type: 'ROUTINE_DAY' });
    const alert = routineItem({ type: 'ROUTINE_ALERT' });
    const reminder = routineItem({ sourceId: 'r', type: 'ROUTINE_REMINDER' });

    mocks.findDue.execute.mockResolvedValue({ hasMore: false, users: [user('user-1')] });
    mocks.routineNotice.collect.mockResolvedValue([day, alert, reminder]);
    await setup().run(now);

    expect(mocks.createSummary.execute).toHaveBeenCalledWith(
      expect.objectContaining({ items: [expect.objectContaining({ type: 'ROUTINE_DAY' })] }),
    );

    mocks.findDue.execute.mockResolvedValue({
      hasMore: false,
      users: [user('user-1', { summaryDue: false, urgentDue: true })],
    });
    mocks.stock.collect.mockResolvedValue([item('FINANCE_INBOX:x', { type: 'FINANCE_INBOX' })]);
    await setup().run(now);

    expect(mocks.createUrgent.execute).toHaveBeenLastCalledWith(
      expect.objectContaining({ candidates: [] }),
    );
  });

  it('SHOULD create the turn alerts right after the summary and count them', async () => {
    const alert = routineItem({ sourceId: 'TURN:task-1:pedro', type: 'ROUTINE_ALERT' });

    mocks.findDue.execute.mockResolvedValue({ hasMore: false, users: [user('user-1')] });
    mocks.routineTurnAlerts.alertsFor.mockResolvedValue(new Map([['user-1', [alert]]]));

    const result = await setup().runSummaries(now);

    expect(mocks.routineTurnAlerts.alertsFor).toHaveBeenCalledTimes(1);
    expect(mocks.routineTurnAlerts.alertsFor).toHaveBeenCalledWith(
      expect.objectContaining({
        localDate: '2026-11-23',
        targets: [expect.objectContaining({ userId: 'user-1' })],
      }),
    );
    expect(mocks.createReminder.execute).toHaveBeenCalledWith(
      expect.objectContaining({ reminders: [alert] }),
    );
    expect(result.created).toBe(2);
  });

  it('SHOULD never ask for alerts in the urgent step and survive a failing alert source', async () => {
    mocks.findDue.execute.mockResolvedValue({
      hasMore: false,
      users: [user('user-1', { summaryDue: false, urgentDue: true })],
    });
    await setup().runUrgent(now);
    expect(mocks.routineTurnAlerts.alertsFor).not.toHaveBeenCalled();

    mocks.findDue.execute.mockResolvedValue({ hasMore: false, users: [user('user-1')] });
    mocks.routineTurnAlerts.alertsFor.mockRejectedValue(new Error('boom'));

    await expect(setup().runSummaries(now)).resolves.toEqual({
      created: 1,
      failedUsers: 0,
      users: 1,
    });
    expect(mocks.createReminder.execute).not.toHaveBeenCalled();
  });
});
