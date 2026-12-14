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
