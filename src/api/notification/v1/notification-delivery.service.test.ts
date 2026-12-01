import { NotificationDeliveryService } from './notification-delivery.service';

const confirm = { execute: jest.fn() };
const id = '6f1c2b9e-1d2a-4c55-9a7e-0b8e3c1f2a10';

it('SHOULD pass the acks to the use case with receivedAt as a Date', async () => {
  await new NotificationDeliveryService(confirm as never).ack({
    acks: [
      { ackToken: 't1', deliveryId: id, receivedAt: '2026-11-30T11:00:07Z' },
      { ackToken: 't2', deliveryId: id },
    ],
  });

  expect(confirm.execute).toHaveBeenCalledWith({
    acks: [
      { ackToken: 't1', deliveryId: id, receivedAt: new Date('2026-11-30T11:00:07Z') },
      { ackToken: 't2', deliveryId: id, receivedAt: undefined },
    ],
  });
});
