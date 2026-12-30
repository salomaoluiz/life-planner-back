import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { defaultPreferences } from '@notification/domain/entity/NotificationPreferences';

import { mocks, setup } from './index.mocks';

function item(overrides: Partial<NotificationItemInput['snapshot']> = {}): NotificationItemInput {
  return {
    dueDate: '2026-12-25',
    module: 'ROUTINE',
    owner: 'FAMILY' as never,
    ownerId: 'family-1',
    route: '/routines/today?date=2026-12-25&request=r1',
    snapshot: {
      actorName: 'Marina',
      description: 'Lixo',
      requestId: 'r1',
      swapEvent: 'ACCEPTED',
      taskName: 'Lixo',
      when: 'hoje 20:00',
      ...overrides,
    },
    sourceId: 'r1:ACCEPTED',
    state: 'DUE_TODAY',
    type: 'ROUTINE_SWAP',
    userIds: ['user-1'],
  };
}
const afternoon = new Date('2026-12-23T17:05:00Z'); // 14:05 in Sao Paulo
const night = new Date('2026-12-24T01:30:00Z'); // 22:30 in Sao Paulo, quiet hours 22:00-07:00

describe('CreateEventNoticesUseCase', () => {
  it('SHOULD create one URGENT notice per event with the text in the locale of the recipient, pushed now outside quiet hours', async () => {
    const preferences = defaultPreferences('user-1');

    await expect(
      setup.execute({
        events: [
          { item: item(), preferences },
          {
            item: item({ swapEvent: 'REFUSED' }),
            preferences: { ...preferences, locale: 'en-US' },
          },
        ],
        now: afternoon,
      }),
    ).resolves.toBe(2);

    expect(mocks.notificationRepository.create).toHaveBeenCalledTimes(2);
    expect(mocks.notificationRepository.create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        body: 'Marina pegou "Lixo" hoje 20:00.',
        kind: 'URGENT',
        localDate: '2026-12-23',
        pushAt: afternoon,
        userId: 'user-1',
      }),
      false,
    );
    expect(mocks.notificationRepository.create).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ title: 'Marina refused "Lixo" hoje 20:00.' }),
      false,
    );
    expect(mocks.notificationRepository.create.mock.calls[0][0].items[0]).toMatchObject({
      dedupeKey: 'ROUTINE_SWAP:r1:ACCEPTED:2026-12-25',
      position: 0,
      route: '/routines/today?date=2026-12-25&request=r1',
    });
  });

  it('SHOULD create the notice at once during quiet hours but delay its push to the end of the window', async () => {
    await setup.execute({
      events: [{ item: item(), preferences: defaultPreferences('user-1') }],
      now: night,
    });

    const written = mocks.notificationRepository.create.mock.calls[0][0];

    // 07:00 in Sao Paulo is 10:00Z.
    expect(written.pushAt).toEqual(new Date('2026-12-24T10:00:00.000Z'));
    expect(written.localDate).toBe('2026-12-23');
  });

  it('SHOULD create nothing and answer 0 for no events', async () => {
    await expect(setup.execute({ events: [], now: afternoon })).resolves.toBe(0);
    expect(mocks.notificationRepository.create).not.toHaveBeenCalled();
  });
});
