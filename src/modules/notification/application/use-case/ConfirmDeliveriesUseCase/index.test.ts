import { mocks, setup } from './index.mocks';

const now = new Date('2026-11-30T11:00:00Z');
const received = new Date('2026-11-30T10:59:00Z');

it('SHOULD confirm the items with a valid token in one call, defaulting receivedAt to now', async () => {
  const confirmed = await setup.execute({
    acks: [
      { ackToken: 'good', deliveryId: 'a', receivedAt: received },
      { ackToken: 'good', deliveryId: 'b' },
    ],
    now,
  });

  expect(confirmed).toBe(1);
  expect(mocks.notificationRepository.confirmDeliveries).toHaveBeenCalledWith(
    [
      { deliveryId: 'a', receivedAt: received },
      { deliveryId: 'b', receivedAt: now },
    ],
    now,
  );
});

it('SHOULD drop a bad token silently AND keep the valid ones', async () => {
  await setup.execute({
    acks: [
      { ackToken: 'bad', deliveryId: 'a' },
      { ackToken: 'good', deliveryId: 'b' },
    ],
    now,
  });

  expect(mocks.notificationRepository.confirmDeliveries).toHaveBeenCalledWith(
    [{ deliveryId: 'b', receivedAt: now }],
    now,
  );
});

it('SHOULD not touch the database WHEN no token is valid', async () => {
  expect(await setup.execute({ acks: [{ ackToken: 'bad', deliveryId: 'a' }], now })).toBe(0);
  expect(mocks.notificationRepository.confirmDeliveries).not.toHaveBeenCalled();
});

it('SHOULD confirm a repeated delivery id once AND default now to the current time', async () => {
  await setup.execute({
    acks: [
      { ackToken: 'good', deliveryId: 'a', receivedAt: received },
      { ackToken: 'good', deliveryId: 'a' },
    ],
  });

  const [acks] = mocks.notificationRepository.confirmDeliveries.mock.calls[0];

  expect(acks).toEqual([{ deliveryId: 'a', receivedAt: received }]);
});
