import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { defaultPreferences } from '@notification/domain/entity/NotificationPreferences';

import { mocks, setup } from './index.mocks';

function reminder(sourceId: string): NotificationItemInput {
  return {
    dueDate: '2027-02-10',
    module: 'TRAVEL',
    owner: 'USER' as never,
    ownerId: 'user-1',
    route: '/travel/t/bookings/b',
    snapshot: {
      bookingKind: 'FLIGHT',
      description: 'TAP 123',
      eventLocal: '2027-02-10T20:10',
      location: 'GRU → LIS',
      offsetKey: 'FLIGHT_3H',
    },
    sourceId,
    state: 'DUE_TODAY',
    type: 'TRAVEL_BOOKING',
  };
}

const preferences = defaultPreferences('user-1');
const now = new Date('2027-02-10T20:00:00Z');

describe('CreateReminderNoticesUseCase (spec 157 FR 4, 12)', () => {
  it('SHOULD create one REMINDER notice per new reminder, pushed at once', async () => {
    const created = await setup.execute({
      now,
      preferences,
      reminders: [reminder('b1:START:FLIGHT_3H:20:10'), reminder('b2:START:FLIGHT_3H:21:10')],
    });

    expect(created).toBe(2);
    expect(mocks.notificationRepository.create).toHaveBeenCalledTimes(2);
    expect(mocks.notificationRepository.create.mock.calls[0][0]).toMatchObject({
      kind: 'REMINDER',
      pushAt: now,
      title: 'Voo em 3 horas: GRU → LIS',
      userId: 'user-1',
    });
    expect(mocks.notificationRepository.create.mock.calls[0][1]).toBe(false);
  });

  it('SHOULD skip a reminder whose key already exists and a repeated one in the same call', async () => {
    mocks.notificationRepository.findExistingKeys.mockResolvedValue(
      new Set(['TRAVEL_BOOKING:b1:START:FLIGHT_3H:20:10:2027-02-10']),
    );

    const created = await setup.execute({
      now,
      preferences,
      reminders: [
        reminder('b1:START:FLIGHT_3H:20:10'),
        reminder('b2:START:FLIGHT_3H:21:10'),
        reminder('b2:START:FLIGHT_3H:21:10'),
      ],
    });

    expect(created).toBe(1);
  });

  it('SHOULD read nothing without reminders', async () => {
    await expect(setup.execute({ now, preferences, reminders: [] })).resolves.toBe(0);
    expect(mocks.notificationRepository.findExistingKeys).not.toHaveBeenCalled();
  });
});

function routineReminder(
  taskId: string,
  overrides: { snapshot?: Partial<NotificationItemInput['snapshot']> } & Omit<
    Partial<NotificationItemInput>,
    'snapshot'
  > = {},
): NotificationItemInput {
  const { snapshot, ...rest } = overrides;

  return {
    dueDate: '2026-12-24',
    groupKey: 'R|user-1|2026-12-24T20:00:00.000Z',
    module: 'ROUTINE',
    owner: 'FAMILY' as never,
    ownerId: 'family-1',
    route: '/routines/today?date=2026-12-24&task=' + taskId,
    snapshot: {
      description: taskId,
      routineName: 'Casa',
      taskId,
      taskName: taskId,
      timeOfDay: '20:00',
      whose: 'MINE',
      ...snapshot,
    },
    sourceId: `${taskId}:20:00`,
    state: 'DUE_TODAY',
    type: 'ROUTINE_REMINDER',
    ...rest,
  };
}

describe('CreateReminderNoticesUseCase with routine groups (spec 180)', () => {
  it('SHOULD create ONE notice for two items with the same group key, ordered by routine then task', async () => {
    const created = await setup.execute({
      now,
      preferences,
      reminders: [
        routineReminder('b', { snapshot: { routineName: 'Casa', taskName: 'Varrer' } }),
        routineReminder('a', { snapshot: { routineName: 'Casa', taskName: 'Regar' } }),
      ],
    });

    expect(created).toBe(1);
    expect(mocks.notificationRepository.create).toHaveBeenCalledTimes(1);

    const notice = mocks.notificationRepository.create.mock.calls[0][0];

    expect(notice).toMatchObject({ kind: 'REMINDER', pushAt: now, title: '2 tarefas agora' });
    expect(
      notice.items.map((entry: { snapshot: { taskName: string } }) => entry.snapshot.taskName),
    ).toEqual(['Regar', 'Varrer']);
  });

  it('SHOULD leave out an item whose key exists and create nothing when none is left', async () => {
    mocks.notificationRepository.findExistingKeys.mockResolvedValue(
      new Set(['ROUTINE_REMINDER:a:20:00:2026-12-24']),
    );

    await expect(
      setup.execute({ now, preferences, reminders: [routineReminder('a'), routineReminder('b')] }),
    ).resolves.toBe(1);
    expect(mocks.notificationRepository.create.mock.calls[0][0].items).toHaveLength(1);

    mocks.notificationRepository.create.mockClear();
    mocks.notificationRepository.findExistingKeys.mockResolvedValue(
      new Set(['ROUTINE_REMINDER:a:20:00:2026-12-24', 'ROUTINE_REMINDER:b:20:00:2026-12-24']),
    );
    await expect(
      setup.execute({ now, preferences, reminders: [routineReminder('a'), routineReminder('b')] }),
    ).resolves.toBe(0);
    expect(mocks.notificationRepository.create).not.toHaveBeenCalled();
  });

  it('SHOULD make an URGENT notice of ROUTINE_ALERT items, grouped as overdue pushes', async () => {
    await setup.execute({
      now,
      preferences,
      reminders: [
        routineReminder('a', {
          groupKey: 'L|user-1|x',
          sourceId: 'LATE:a:20:00',
          type: 'ROUTINE_ALERT',
        }),
      ],
    });

    expect(mocks.notificationRepository.create.mock.calls[0][0]).toMatchObject({
      kind: 'URGENT',
      title: 'a está atrasada',
    });
  });

  it('SHOULD make an URGENT notice of a turn alert without group key and keep the travel path unchanged', async () => {
    await setup.execute({
      now,
      preferences,
      reminders: [
        routineReminder('a', {
          groupKey: undefined,
          snapshot: { count: 3, memberId: 'user-1', mode: 'ROTATION', routineEvent: 'TURN' },
          sourceId: 'TURN:a:user-1',
          type: 'ROUTINE_ALERT',
          userIds: ['user-1'],
        }),
        reminder('b1:START:FLIGHT_3H:20:10'),
      ],
    });

    expect(mocks.notificationRepository.create.mock.calls[0][0]).toMatchObject({
      kind: 'URGENT',
      title: 'Você não fez a nas últimas 3 vezes',
    });
    expect(mocks.notificationRepository.create.mock.calls[1][0]).toMatchObject({
      kind: 'REMINDER',
      title: 'Voo em 3 horas: GRU → LIS',
    });
  });
});
