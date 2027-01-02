import { DueTimedOccurrence } from '@routine/application/use-case/GetDueTimedOccurrencesUseCase';
import { timedTask } from '@routine/domain/service/RoutineNoticeRecipients/fixtures';

import { RoutineReminderSource } from './RoutineReminderSource';

const getDue = { execute: jest.fn() };
const members = { execute: jest.fn() };
const devices = { execute: jest.fn() };
const names = { execute: jest.fn() };
function build() {
  return new RoutineReminderSource(
    members as never,
    names as never,
    devices as never,
    getDue as never,
  );
}
function occurrence(
  time: string,
  overrides: { taskId?: string } & Partial<DueTimedOccurrence> = {},
): DueTimedOccurrence {
  const { taskId = 'task-1', ...rest } = overrides;
  const task = timedTask({ id: taskId, name: 'Regar as plantas' });

  return {
    dueDate: '2026-12-24',
    ownerUserId: null,
    recipients: ['ana'],
    routine: task.routine,
    swappedFrom: null,
    task,
    time,
    whose: 'ANY_MEMBER',
    ...rest,
  };
}
function plan(occurrences: DueTimedOccurrence[], mutes: string[] = []) {
  getDue.execute.mockResolvedValue({ mutes: new Set(mutes), occurrences });
}
function user(userId: string, overrides: Record<string, unknown> = {}) {
  return {
    locale: 'pt-BR',
    quietEndMinute: 420,
    quietStartMinute: 1320,
    timeZone: 'America/Sao_Paulo',
    userId,
    ...overrides,
  };
}
// 20:00 in Sao Paulo (UTC-3) is 23:00 UTC.
const AT_2000 = new Date('2026-12-24T23:00:00.000Z');

beforeEach(() => {
  jest.resetAllMocks();
  devices.execute.mockResolvedValue(new Set(['ana', 'bia']));
  names.execute.mockResolvedValue([]);
  members.execute.mockResolvedValue(new Map());
});

describe('RoutineReminderSource', () => {
  it('SHOULD create the 20:00 reminder at the 20:00 tick and until 59 minutes later', async () => {
    plan([occurrence('20:00')]);

    for (const now of [AT_2000, new Date('2026-12-24T23:59:00.000Z')]) {
      const [reminder] = await build().remind([user('ana')], now);

      expect(reminder).toMatchObject({
        anticipated: false,
        fireAt: AT_2000,
        item: { sourceId: 'task-1:20:00', type: 'ROUTINE_REMINDER' },
        userId: 'ana',
      });
    }
  });

  it('SHOULD drop the reminder 61 minutes later and create the 21:00 overdue push on the 21:15 tick', async () => {
    plan([occurrence('20:00')]);

    const late = await build().remind([user('ana')], new Date('2026-12-25T00:15:00.000Z'));

    expect(late).toHaveLength(1);
    expect(late[0]).toMatchObject({
      fireAt: new Date('2026-12-25T00:00:00.000Z'),
      item: {
        dueDate: '2026-12-24',
        sourceId: 'LATE:task-1:20:00',
        state: 'OVERDUE',
        type: 'ROUTINE_ALERT',
      },
    });
  });

  it('SHOULD read the time in the time zone of each recipient', async () => {
    plan([occurrence('20:00', { recipients: ['ana', 'bia'] })]);

    // 20:00 in Lisbon (UTC+0 in December) is 20:00 UTC; in Sao Paulo 23:00 UTC.
    const lisbon = await build().remind(
      [user('bia', { timeZone: 'Europe/Lisbon' })],
      new Date('2026-12-24T20:00:00.000Z'),
    );
    const saoPaulo = await build().remind([user('ana')], new Date('2026-12-24T20:00:00.000Z'));

    expect(lisbon.map((entry) => entry.userId)).toEqual(['bia']);
    expect(saoPaulo).toEqual([]);
  });

  it('SHOULD drop a 06:30 reminder in the quiet hours but keep its 07:30 overdue push', async () => {
    plan([occurrence('06:30', { dueDate: '2026-12-25' })]);

    // 06:30 local is 09:30 UTC; the overdue push is 07:30 local, 10:30 UTC.
    await expect(
      build().remind([user('ana')], new Date('2026-12-25T09:35:00.000Z')),
    ).resolves.toEqual([]);

    const late = await build().remind([user('ana')], new Date('2026-12-25T10:35:00.000Z'));

    expect(late.map((entry) => entry.item.type)).toEqual(['ROUTINE_ALERT']);
  });

  it('SHOULD keep a 21:30 reminder and drop its 22:30 overdue push', async () => {
    plan([occurrence('21:30')]);

    // 21:30 local is 00:30 UTC of the 25th.
    const reminder = await build().remind([user('ana')], new Date('2026-12-25T00:35:00.000Z'));

    expect(reminder.map((entry) => entry.item.type)).toEqual(['ROUTINE_REMINDER']);
    await expect(
      build().remind([user('ana')], new Date('2026-12-25T01:35:00.000Z')),
    ).resolves.toEqual([]);
  });

  it('SHOULD group the keys by recipient and minute and carry the routine fields without e-mails', async () => {
    plan([occurrence('20:00'), occurrence('20:00', { taskId: 'task-2' })]);

    const [first, second] = await build().remind([user('ana')], AT_2000);

    expect(first.item.groupKey).toBe(second.item.groupKey);
    expect(first.item).toMatchObject({
      module: 'ROUTINE',
      owner: 'FAMILY',
      ownerId: 'family-1',
      route: '/routines/today?date=2026-12-24&task=task-1',
      snapshot: {
        routineEvent: 'REMINDER',
        routineName: 'House',
        taskId: 'task-1',
        taskName: 'Regar as plantas',
        timeOfDay: '20:00',
        whose: 'ANY_MEMBER',
      },
      userIds: ['ana'],
    });
    expect(JSON.stringify(first.item)).not.toContain('@');
  });

  it('SHOULD name the other assignee of a SEVERAL task with ONE batch and count the rest', async () => {
    plan([occurrence('20:00', { recipients: ['ana', 'bia', 'caio'], whose: 'SEVERAL' })]);
    names.execute.mockResolvedValue([
      { email: 'x@y', id: 'bia', name: 'Bia' },
      { email: 'x@z', id: 'caio', name: 'Caio' },
      { email: 'x@w', id: 'ana', name: 'Ana' },
    ]);

    const [reminder] = await build().remind([user('ana')], AT_2000);

    expect(reminder.item.snapshot).toMatchObject({ more: 1, partnerName: 'Bia', whose: 'SEVERAL' });
    expect(names.execute).toHaveBeenCalledTimes(1);
  });

  it('SHOULD give nothing for a muted routine or a recipient the tick did not load', async () => {
    plan([occurrence('20:00', { recipients: ['ana', 'bia'] })], ['routine-1|ana']);

    await expect(build().remind([user('ana')], AT_2000)).resolves.toEqual([]);
    await expect(build().remind([], AT_2000)).resolves.toEqual([]);
    await expect(build().remind([user('caio')], AT_2000)).resolves.toEqual([]);
  });

  it('SHOULD name as candidates only the unmuted recipients with a device', async () => {
    plan([occurrence('20:00', { recipients: ['ana', 'bia', 'caio'] })], ['routine-1|bia']);
    devices.execute.mockResolvedValue(new Set(['ana', 'bia']));

    await expect(build().candidateUserIds(AT_2000)).resolves.toEqual(['ana']);
    expect(devices.execute).toHaveBeenCalledWith({ userIds: ['ana', 'caio'] });
  });

  it('SHOULD load the plan ONCE for the candidates and every page of the same tick, and again for another tick', async () => {
    plan([occurrence('20:00', { recipients: ['ana', 'bia'] })]);

    const source = build();

    await source.candidateUserIds(AT_2000);
    await source.remind([user('ana')], AT_2000);
    await source.remind([user('bia')], AT_2000);

    expect(getDue.execute).toHaveBeenCalledTimes(1);
    expect(devices.execute).toHaveBeenCalledTimes(1);

    await source.remind([user('ana')], new Date('2026-12-24T23:05:00.000Z'));

    expect(getDue.execute).toHaveBeenCalledTimes(2);
  });

  it('SHOULD read the UTC dates around today and resolve the members of the families it finds', async () => {
    plan([]);
    members.execute.mockResolvedValue(new Map([['family-1', ['ana']]]));

    await build().candidateUserIds(AT_2000);

    const call = getDue.execute.mock.calls[0][0];

    expect(call).toMatchObject({ from: '2026-12-23', to: '2026-12-25' });
    await expect(call.memberIdsByFamily(['family-1'])).resolves.toEqual(
      new Map([['family-1', ['ana']]]),
    );
    expect(members.execute).toHaveBeenCalledWith({ familyIds: ['family-1'] });
  });
});

describe('RoutineReminderSource goal tasks (spec 191)', () => {
  it('SHOULD carry the progress of a goal task on the reminder and the late alert', async () => {
    plan([
      occurrence('20:00', {
        goal: { goal: 20, total: 12, unit: 'PAGES' as never, unitLabel: null },
      }),
    ]);

    const [reminder] = await build().remind([user('ana')], AT_2000);

    expect(reminder.item.snapshot.goal).toEqual({ goal: 20, total: 12, unit: 'PAGES' });
    expect(reminder.item.type).toBe('ROUTINE_REMINDER');

    const late = await build().remind([user('ana')], new Date('2026-12-25T00:00:00.000Z'));

    expect(late.find((entry) => entry.item.type === 'ROUTINE_ALERT')?.item.snapshot.goal).toEqual({
      goal: 20,
      total: 12,
      unit: 'PAGES',
    });
  });

  it('SHOULD carry no goal on a task without one', async () => {
    plan([occurrence('20:00')]);

    const [reminder] = await build().remind([user('ana')], AT_2000);

    expect(reminder.item.snapshot).not.toHaveProperty('goal');
  });
});
