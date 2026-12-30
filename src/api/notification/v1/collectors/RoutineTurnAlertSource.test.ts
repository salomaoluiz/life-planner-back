import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { RoutineTurnAlertSource } from './RoutineTurnAlertSource';

const members = { execute: jest.fn() };
const names = { execute: jest.fn() };
const streaks = { execute: jest.fn() };
const mutes = { execute: jest.fn() };
const setup = new RoutineTurnAlertSource(
  members as never,
  names as never,
  streaks as never,
  mutes as never,
);
const now = new Date('2026-12-24T11:00:00.000Z');
const entry = {
  count: 3,
  dueDates: ['2026-12-21', '2026-12-18', '2026-12-16'],
  familyId: 'family-1',
  memberId: 'pedro',
  mode: 'ROTATION' as const,
  routineId: 'routine-1',
  routineName: 'Casa',
  streakStartDate: '2026-12-16',
  taskId: 'task-1',
  taskName: 'Tirar o lixo',
};
function input(targets = [target('ana'), target('pedro')]) {
  return { localDate: '2026-12-24', now, targets };
}
function target(userId: string, overrides: Record<string, unknown> = {}) {
  return {
    disabledTypes: [],
    owners: [
      { owner: OwnerType.USER, ownerId: userId },
      { owner: OwnerType.FAMILY, ownerId: 'family-1' },
    ],
    userId,
    ...overrides,
  };
}

beforeEach(() => {
  jest.resetAllMocks();
  members.execute.mockResolvedValue(new Map([['family-1', ['ana', 'pedro']]]));
  streaks.execute.mockResolvedValue([entry]);
  mutes.execute.mockResolvedValue(new Set());
  names.execute.mockResolvedValue([{ email: 'p@x', id: 'pedro', name: 'Pedro' }]);
});

describe('RoutineTurnAlertSource', () => {
  it('SHOULD give every member of the family one alert item with the streak key and no e-mail', async () => {
    const result = await setup.alertsFor(input());

    expect([...result.keys()]).toEqual(['ana', 'pedro']);
    expect(result.get('ana')?.[0]).toMatchObject({
      dueDate: '2026-12-16',
      module: 'ROUTINE',
      owner: 'FAMILY',
      ownerId: 'family-1',
      route: '/routines/overdue?person=pedro',
      snapshot: {
        count: 3,
        memberId: 'pedro',
        memberName: 'Pedro',
        missedDates: ['2026-12-21', '2026-12-18', '2026-12-16'],
        mode: 'ROTATION',
        routineEvent: 'TURN',
        routineName: 'Casa',
        taskId: 'task-1',
        taskName: 'Tirar o lixo',
      },
      sourceId: 'TURN:task-1:pedro',
      state: 'OVERDUE',
      type: 'ROUTINE_ALERT',
      userIds: ['ana'],
    });
    expect(result.get('pedro')?.[0].userIds).toEqual(['pedro']);
    expect(JSON.stringify([...result.values()])).not.toContain('@');
  });

  it('SHOULD keep the same dedupe parts on the fourth miss (same streak start) and a new one after a done', async () => {
    const first = (await setup.alertsFor(input())).get('ana')?.[0];

    streaks.execute.mockResolvedValue([{ ...entry, count: 4 }]);
    const fourth = (await setup.alertsFor(input())).get('ana')?.[0];

    streaks.execute.mockResolvedValue([{ ...entry, streakStartDate: '2026-12-22' }]);
    const again = (await setup.alertsFor(input())).get('ana')?.[0];

    expect([fourth?.sourceId, fourth?.dueDate]).toEqual([first?.sourceId, first?.dueDate]);
    expect(again?.dueDate).toBe('2026-12-22');
  });

  it('SHOULD read each source once for the whole page', async () => {
    await setup.alertsFor(input());

    expect(members.execute).toHaveBeenCalledTimes(1);
    expect(streaks.execute).toHaveBeenCalledTimes(1);
    expect(mutes.execute).toHaveBeenCalledTimes(1);
    expect(names.execute).toHaveBeenCalledTimes(1);
    expect(streaks.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        accessibleOwners: [{ owner: 'FAMILY', ownerId: 'family-1' }],
        clock: { minutes: 0, today: '2026-12-24' },
      }),
    );
  });

  it('SHOULD give nothing to a user with the type off, a muted routine or without that family', async () => {
    mutes.execute.mockResolvedValue(new Set(['routine-1|ana']));

    const result = await setup.alertsFor(
      input([
        target('ana'),
        target('pedro', { disabledTypes: ['ROUTINE_ALERT'] }),
        target('lia', { owners: [{ owner: OwnerType.USER, ownerId: 'lia' }] }),
        target('caio'),
      ]),
    );

    expect(result.size).toBe(0);
  });

  it('SHOULD read nothing without a family or without a streak', async () => {
    await expect(
      setup.alertsFor(
        input([target('lia', { owners: [{ owner: OwnerType.USER, ownerId: 'lia' }] })]),
      ),
    ).resolves.toEqual(new Map());
    expect(members.execute).not.toHaveBeenCalled();

    streaks.execute.mockResolvedValue([]);
    await expect(setup.alertsFor(input())).resolves.toEqual(new Map());
    expect(mutes.execute).not.toHaveBeenCalled();
  });

  it('SHOULD give a family whose archived or switched-off state removed it from the owners no alert', async () => {
    const result = await setup.alertsFor(
      input([target('ana', { owners: [{ owner: OwnerType.USER, ownerId: 'ana' }] })]),
    );

    expect(result.size).toBe(0);
  });

  it('SHOULD fall back to an empty name and skip a family the member lookup did not return', async () => {
    names.execute.mockResolvedValue([]);

    const result = await setup.alertsFor(input([target('ana')]));

    expect(result.get('ana')?.[0].snapshot.memberName).toBe('');

    members.execute.mockResolvedValue(new Map());
    await expect(setup.alertsFor(input([target('ana')]))).resolves.toEqual(new Map());
  });
});
