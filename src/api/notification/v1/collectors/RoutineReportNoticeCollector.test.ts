import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { RoutineReportNoticeCollector } from './RoutineReportNoticeCollector';

const members = { execute: jest.fn() };
const reports = { execute: jest.fn() };
const setup = new RoutineReportNoticeCollector(members as never, reports as never);
const now = new Date('2026-12-28T12:00:00.000Z');
const request = {
  disabledTypesByUser: { ana: [], bia: ['ROUTINE_REPORT' as const] },
  localDate: '2026-12-28',
  locales: { ana: 'en-US' as const, bia: 'pt-BR' as const },
  mode: 'summary' as const,
  now,
  ownerNames: { 'family-1': 'Silva family' },
  owners: [],
  ownersByUser: {
    ana: [
      { owner: OwnerType.USER, ownerId: 'ana' },
      { owner: OwnerType.FAMILY, ownerId: 'family-1' },
    ],
    bia: [{ owner: OwnerType.USER, ownerId: 'bia' }],
  },
  timeZones: { ana: 'America/Sao_Paulo', bia: 'America/Sao_Paulo' },
  userIds: ['ana', 'bia'],
};
const family = {
  done: 34,
  end: '2026-12-27',
  kind: 'WEEK',
  mine: 100,
  missed: 5,
  owner: { id: 'family-1', type: 'FAMILY' },
  rate: 87,
  start: '2026-12-21',
};
const personal = {
  ...family,
  done: 24,
  mine: null,
  missed: 2,
  owner: { id: 'ana', type: 'USER' },
  rate: 92,
};

beforeEach(() => {
  jest.resetAllMocks();
  members.execute.mockResolvedValue(new Map([['family-1', ['ana', 'caio']]]));
  reports.execute.mockResolvedValue(new Map([['ana', [family, personal]]]));
});

describe('RoutineReportNoticeCollector (spec 183)', () => {
  it('SHOULD build one item per owner with the route, the source id AND the text of the center', async () => {
    const items = await setup.collect(request);

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      dueDate: '2026-12-28',
      module: 'ROUTINE',
      owner: 'FAMILY',
      ownerId: 'family-1',
      route: '/routines/summary?kind=WEEK&start=2026-12-21&owner=family-1',
      snapshot: {
        description: 'Silva family: 87% (34 done, 5 missed). You: 100%.',
        mine: 100,
        ownerName: 'Silva family',
        reportKind: 'WEEK',
        reportRate: 87,
        routineEvent: 'REPORT',
      },
      sourceId: 'family-1:WEEK:2026-12-21',
      state: 'DUE_TODAY',
      type: 'ROUTINE_REPORT',
      userIds: ['ana'],
    });
    expect(items[1]).toMatchObject({
      owner: 'USER',
      route: '/routines/summary?kind=WEEK&start=2026-12-21&owner=PERSONAL',
      snapshot: { description: 'Personal: 92% (24 done, 2 missed).' },
      sourceId: 'PERSONAL:WEEK:2026-12-21',
    });
    expect(items[1].snapshot).not.toHaveProperty('ownerName');
  });

  it('SHOULD skip a user with the type off BEFORE the use case runs AND read only for the others', async () => {
    await setup.collect(request);

    expect(reports.execute).toHaveBeenCalledTimes(1);
    expect(
      reports.execute.mock.calls[0][0].users.map((user: { userId: string }) => user.userId),
    ).toEqual(['ana']);
    reports.execute.mockClear();
    expect(
      await setup.collect({
        ...request,
        disabledTypesByUser: { ana: ['ROUTINE_REPORT'], bia: ['ROUTINE_REPORT'] },
      }),
    ).toEqual([]);
    expect(reports.execute).not.toHaveBeenCalled();
  });

  it('SHOULD read nothing on a day that closes no period, outside summary mode AND without the disabled types', async () => {
    expect(await setup.collect({ ...request, localDate: '2026-12-29' })).toEqual([]);
    expect(await setup.collect({ ...request, mode: 'urgent' })).toEqual([]);
    expect(await setup.collect({ ...request, disabledTypesByUser: undefined })).toEqual([]);
    expect(reports.execute).not.toHaveBeenCalled();
  });

  it('SHOULD give the members of the families to the use case AND use the user zone', async () => {
    await setup.collect(request);

    const [call] = reports.execute.mock.calls[0];

    expect(call.now).toBe(now);
    expect(call.users[0]).toMatchObject({
      memberIdsByFamily: new Map([['family-1', ['ana', 'caio']]]),
      timeZone: 'America/Sao_Paulo',
      userId: 'ana',
    });
  });
});
