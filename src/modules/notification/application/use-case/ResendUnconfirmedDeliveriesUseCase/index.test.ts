import { ResendCandidate } from '@notification/domain/entity/NotificationEntity';

import { mocks, setup } from './index.mocks';

// 08:30 in São Paulo
const now = new Date('2026-11-30T11:30:00Z');
function applied() {
  return mocks.notificationRepository.applyResends.mock.calls[0][0];
}
function candidate(id: string, overrides: Partial<ResendCandidate> = {}): ResendCandidate {
  return {
    delivery: {
      attempts: 0,
      body: 'Iogurte natural',
      deviceId: `device-${id}`,
      id,
      notificationId: 'n-1',
      provider: 'WEB_PUSH',
      route: '/notifications',
      title: 'Hoje: 1 avisos',
      token: `https://push.example.com/${id}`,
      webAuth: 'a',
      webP256dh: 'p',
    },
    localDate: '2026-11-30',
    quietEndMinute: 420,
    quietStartMinute: 1320,
    resendCount: 0,
    stop: false,
    timeZone: 'America/Sao_Paulo',
    ...overrides,
  };
}

it('SHOULD resend with the same payload, delivery id and token AND schedule the next gap (2 h after the 1st resend)', async () => {
  mocks.notificationRepository.findDueResends.mockResolvedValue([candidate('w')]);

  expect(await setup.execute({ now })).toEqual({ dropped: 0, invalid: 0, resent: 1, retried: 0 });
  expect(mocks.pushSender.sendWeb).toHaveBeenCalledWith(
    { auth: 'a', endpoint: 'https://push.example.com/w', p256dh: 'p' },
    {
      body: 'Iogurte natural',
      data: {
        ackToken: 'token-w',
        deliveryId: 'w',
        notificationId: 'n-1',
        route: '/notifications',
      },
      title: 'Hoje: 1 avisos',
    },
  );
  expect(applied()).toEqual([
    { id: 'w', nextAttemptAt: new Date('2026-11-30T13:30:00Z'), resendCount: 1, sent: true },
  ]);
  expect(mocks.notificationRepository.applyResends).toHaveBeenCalledWith(expect.anything(), now);
});

it('SHOULD walk the ladder 30 min, 2 h, 4 h AND schedule nothing after the 3rd resend', async () => {
  mocks.notificationRepository.findDueResends.mockResolvedValue([
    candidate('a', { resendCount: 1 }),
    candidate('b', { resendCount: 2 }),
  ]);

  await setup.execute({ now });

  expect(applied()).toEqual([
    { id: 'a', nextAttemptAt: new Date('2026-11-30T15:30:00Z'), resendCount: 2, sent: true },
    { id: 'b', nextAttemptAt: now, resendCount: 3, sent: true },
  ]);
});

it('SHOULD drop without sending WHEN a stop condition holds (confirmed, read, app opened, other day, quiet hours)', async () => {
  mocks.notificationRepository.findDueResends.mockResolvedValue([
    candidate('stop', { stop: true }),
    candidate('old', { localDate: '2026-11-29' }),
    candidate('quiet', { quietEndMinute: 600, quietStartMinute: 480 }),
  ]);

  expect(await setup.execute({ now })).toEqual({ dropped: 3, invalid: 0, resent: 0, retried: 0 });
  expect(mocks.pushSender.sendWeb).not.toHaveBeenCalled();
  expect(applied()).toEqual(
    ['stop', 'old', 'quiet'].map((id) => ({
      id,
      nextAttemptAt: now,
      resendCount: 3,
      sent: false,
    })),
  );
});

it('SHOULD count a failed send as a resend that is not SENT again, never FAILED', async () => {
  mocks.pushSender.sendWeb.mockResolvedValue({ retry: true });
  mocks.notificationRepository.findDueResends.mockResolvedValue([candidate('w')]);

  expect(await setup.execute({ now })).toEqual({ dropped: 0, invalid: 0, resent: 0, retried: 1 });
  expect(applied()).toEqual([
    { id: 'w', nextAttemptAt: new Date('2026-11-30T13:30:00Z'), resendCount: 1, sent: false },
  ]);
});

it('SHOULD delete the device WHEN the endpoint is gone (404/410) AND not update that delivery', async () => {
  mocks.pushSender.sendWeb.mockResolvedValue({ gone: true });
  mocks.notificationRepository.findDueResends.mockResolvedValue([candidate('w')]);

  expect(await setup.execute({ now })).toEqual({ dropped: 0, invalid: 1, resent: 0, retried: 0 });
  expect(mocks.notificationDeviceRepository.deleteMany).toHaveBeenCalledWith(['device-w']);
  expect(applied()).toEqual([]);
});

it('SHOULD send at most 20 requests in flight', async () => {
  let inFlight = 0;
  let peak = 0;
  mocks.pushSender.sendWeb.mockImplementation(async () => {
    inFlight += 1;
    peak = Math.max(peak, inFlight);
    await Promise.resolve();
    inFlight -= 1;

    return { ok: true };
  });
  mocks.notificationRepository.findDueResends.mockResolvedValue(
    Array.from({ length: 45 }, (_, index) => candidate(`w-${index}`)),
  );

  await setup.execute({ now });

  expect(peak).toBe(20);
});

it('SHOULD do nothing WHEN nothing is due AND default to the current time', async () => {
  expect(await setup.execute()).toEqual({ dropped: 0, invalid: 0, resent: 0, retried: 0 });
  expect(mocks.notificationRepository.findDueResends).toHaveBeenCalledWith(expect.any(Date), 1000);
  expect(mocks.notificationDeviceRepository.deleteMany).not.toHaveBeenCalled();
});
