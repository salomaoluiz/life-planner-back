import { NotFoundException } from '@nestjs/common';

import { defaultPreferences } from '@notification/domain/entity/NotificationPreferences';

import { NotificationService } from './notification.service';

const mocks = {
  families: { execute: jest.fn() },
  getPreferences: { execute: jest.fn() },
  getUnread: { execute: jest.fn() },
  list: { execute: jest.fn() },
  markAll: { execute: jest.fn() },
  markRead: { execute: jest.fn() },
  tick: { preview: jest.fn() },
  update: { execute: jest.fn() },
};
const service = new NotificationService(
  { notificationTickMinutes: 15 } as never,
  mocks.getPreferences as never,
  mocks.getUnread as never,
  mocks.families as never,
  mocks.list as never,
  mocks.markAll as never,
  mocks.markRead as never,
  mocks.tick as never,
  mocks.update as never,
);
const preferences = {
  ...defaultPreferences('user-1'),
  disabledTypes: ['FINANCE_INVOICE_DUE' as const],
};
const families = [
  { archived: false, familyId: 'family-1', name: 'Casa Exemplo' },
  { archived: true, familyId: 'family-old', name: 'Antiga' },
];

beforeEach(() => {
  jest.resetAllMocks();
  mocks.families.execute.mockResolvedValue(families);
  mocks.getPreferences.execute.mockResolvedValue({ disabledFamilyIds: ['family-1'], preferences });
  mocks.update.execute.mockResolvedValue({ disabledFamilyIds: [], preferences });
});

it('SHOULD render a notice with ISO dates AND no user id', async () => {
  mocks.list.execute.mockResolvedValue({
    items: [
      {
        createdAt: new Date('2026-11-23T11:00:04Z'),
        id: 'n-1',
        itemCount: 698,
        items: [
          {
            dedupeKey: 'k',
            dueDate: '2026-11-23',
            owner: 'USER',
            ownerId: 'u',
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
        readAt: new Date('2026-11-23T12:00:00Z'),
        title: 'Hoje',
        userId: 'user-1',
      },
    ],
    nextCursor: 'c',
  });

  const page = await service.list('user-1', { module: 'STOCK' });

  expect(mocks.list.execute).toHaveBeenCalledWith({ module: 'STOCK', userId: 'user-1' });
  expect(page).toEqual({
    items: [
      {
        createdAt: '2026-11-23T11:00:04.000Z',
        id: 'n-1',
        itemCount: 698,
        items: [
          {
            dueDate: '2026-11-23',
            route: '/r',
            snapshot: { description: 'x' },
            state: 'DUE_TODAY',
            type: 'STOCK_EXPIRING',
          },
        ],
        kind: 'SUMMARY',
        localDate: '2026-11-23',
        readAt: '2026-11-23T12:00:00.000Z',
        title: 'Hoje',
      },
    ],
    nextCursor: 'c',
  });
});

it('SHOULD answer readAt null for an unread notice', async () => {
  mocks.list.execute.mockResolvedValue({
    items: [
      {
        createdAt: new Date(),
        id: 'n',
        items: [],
        kind: 'URGENT',
        localDate: '2026-11-23',
        readAt: null,
        title: 't',
      },
    ],
  });

  expect((await service.list('user-1', {})).items[0].readAt).toBeNull();
});

it('SHOULD forward the read calls with the caller as the user', async () => {
  mocks.getUnread.execute.mockResolvedValue({ count: 2 });

  await service.markRead('user-1', 'n-1');
  await service.markAllRead('user-1', '2026-11-20T00:00:00.000Z');
  await service.markAllRead('user-1');

  expect(await service.getUnreadStats('user-1')).toEqual({ count: 2 });
  expect(mocks.markRead.execute).toHaveBeenCalledWith({ id: 'n-1', userId: 'user-1' });
  expect(mocks.markAll.execute).toHaveBeenNthCalledWith(1, {
    before: new Date('2026-11-20T00:00:00.000Z'),
    userId: 'user-1',
  });
  expect(mocks.markAll.execute).toHaveBeenNthCalledWith(2, { before: undefined, userId: 'user-1' });
});

it('SHOULD answer the preferences with times, the type switches AND only ACTIVE families', async () => {
  expect(await service.getPreferences('user-1')).toEqual({
    billLeadDays: 3,
    families: [{ enabled: false, familyId: 'family-1', name: 'Casa Exemplo' }],
    groups: {
      ROUTINE: [
        'ROUTINE_SWAP',
        'ROUTINE_POINTS',
        'ROUTINE_COMMENT',
        'ROUTINE_REMINDER',
        'ROUTINE_DAY',
        'ROUTINE_ALERT',
        'ROUTINE_REPORT',
      ],
      TRAVEL: [
        'TRAVEL_BOOKING',
        'TRAVEL_PREPARATION',
        'TRAVEL_STATUS',
        'TRAVEL_DAY_EXPENSES',
        'TRAVEL_BUDGET',
        'TRAVEL_FX_ALERT',
        'TRAVEL_CLOSING',
      ],
    },
    invoiceLeadDays: 3,
    locale: 'pt-BR',
    quietEnd: '07:00',
    quietStart: '22:00',
    summaryTime: '08:00',
    tickMinutes: 15,
    timeZone: 'America/Sao_Paulo',
    types: {
      FINANCE_BILL_DUE: true,
      FINANCE_INBOX: true,
      FINANCE_INVOICE_DUE: false,
      INVESTMENT_REVIEW_DUE: true,
      MARKET_DATA_SOURCE: true,
      ROUTINE_ALERT: true,
      ROUTINE_COMMENT: true,
      ROUTINE_DAY: true,
      ROUTINE_POINTS: true,
      ROUTINE_REMINDER: true,
      ROUTINE_REPORT: true,
      ROUTINE_SWAP: true,
      STOCK_EXPIRING: true,
      STOCK_OPENED_EXPIRING: true,
      TRAVEL_BOOKING: true,
      TRAVEL_BUDGET: true,
      TRAVEL_CLOSING: true,
      TRAVEL_DAY_EXPENSES: true,
      TRAVEL_FX_ALERT: true,
      TRAVEL_PREPARATION: true,
      TRAVEL_STATUS: true,
    },
  });
});

it('SHOULD translate a PATCH into minutes, keep the types that were not sent AND pass the member families', async () => {
  await service.updatePreferences('user-1', {
    families: [{ enabled: false, familyId: 'family-1' }],
    quietEnd: '06:30',
    summaryTime: '09:15',
    types: { STOCK_EXPIRING: false },
  });

  expect(mocks.update.execute).toHaveBeenCalledWith({
    families: [{ enabled: false, familyId: 'family-1' }],
    memberFamilyIds: ['family-1'],
    patch: {
      billLeadDays: undefined,
      disabledTypes: ['STOCK_EXPIRING', 'FINANCE_INVOICE_DUE'],
      invoiceLeadDays: undefined,
      locale: undefined,
      quietEndMinute: 390,
      quietStartMinute: undefined,
      summaryMinute: 555,
      timeZone: undefined,
    },
    tickMinutes: 15,
    userId: 'user-1',
  });
});

it('SHOULD turn a type back on AND leave disabledTypes alone WHEN no types are sent', async () => {
  await service.updatePreferences('user-1', {
    quietStart: '23:00',
    types: { FINANCE_INVOICE_DUE: true },
  });
  await service.updatePreferences('user-1', {});

  expect(mocks.update.execute.mock.calls[0][0].patch).toEqual(
    expect.objectContaining({ disabledTypes: [], quietStartMinute: 1380 }),
  );
  expect(mocks.update.execute.mock.calls[1][0].patch.disabledTypes).toBeUndefined();
});

it('SHOULD answer ROUTINE_REPORT off AND every other type on for the default preferences (spec 183)', async () => {
  mocks.getPreferences.execute.mockResolvedValueOnce({
    disabledFamilyIds: [],
    preferences: defaultPreferences('user-1'),
  });

  const { types } = await service.getPreferences('user-1');

  expect(types.ROUTINE_REPORT).toBe(false);
  expect(Object.values(types).filter(Boolean)).toHaveLength(Object.values(types).length - 1);
});

it('SHOULD turn ROUTINE_REPORT on keeping the others AND keep it off WHEN the PATCH does not mention it (spec 183)', async () => {
  mocks.getPreferences.execute.mockResolvedValue({
    disabledFamilyIds: [],
    preferences: defaultPreferences('user-1'),
  });
  await service.updatePreferences('user-1', { types: { ROUTINE_REPORT: true } });
  await service.updatePreferences('user-1', { types: { STOCK_EXPIRING: false } });

  expect(mocks.update.execute.mock.calls[0][0].patch.disabledTypes).toEqual([]);
  expect(mocks.update.execute.mock.calls[1][0].patch.disabledTypes).toEqual([
    'STOCK_EXPIRING',
    'ROUTINE_REPORT',
  ]);
});

it('SHOULD answer the summary preview with the count AND hasItems', async () => {
  mocks.tick.preview.mockResolvedValueOnce([{}, {}]).mockResolvedValueOnce([]);
  const now = new Date('2026-11-23T11:00:00Z');

  expect(await service.summaryPreview('user-1', now)).toEqual({ count: 2, hasItems: true });
  expect(await service.summaryPreview('user-1', now)).toEqual({ count: 0, hasItems: false });
  expect(mocks.tick.preview).toHaveBeenCalledWith(preferences, new Set(['family-1']), now);
});

it('SHOULD default the preview to the current time', async () => {
  mocks.tick.preview.mockResolvedValue([]);

  await service.summaryPreview('user-1');

  expect(mocks.tick.preview).toHaveBeenCalledWith(preferences, expect.any(Set), expect.any(Date));
  void NotFoundException;
});
