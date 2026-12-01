import { PATH_METADATA, VERSION_METADATA } from '@nestjs/common/constants';
import { Test } from '@nestjs/testing';

import { NotificationDeliveryController } from '@api/notification/v1/notification-delivery.controller';
import { NotificationDeliveryService } from '@api/notification/v1/notification-delivery.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { IS_PUBLIC_KEY } from '@shared/infra/http/decorators/Public';

const serviceMock = { ack: jest.fn() };
const id = '6f1c2b9e-1d2a-4c55-9a7e-0b8e3c1f2a10';

async function build() {
  const module = await Test.createTestingModule({
    controllers: [NotificationDeliveryController],
    providers: [{ provide: NotificationDeliveryService, useValue: serviceMock }],
  }).compile();

  return module.get(NotificationDeliveryController);
}

beforeEach(() => jest.resetAllMocks());

it('SHOULD be public AND served at /notifications/deliveries/ack under URI version 1', () => {
  const handler = NotificationDeliveryController.prototype.ack;

  expect(Reflect.getMetadata(PATH_METADATA, NotificationDeliveryController)).toBe(
    'notifications/deliveries',
  );
  expect(Reflect.getMetadata(VERSION_METADATA, NotificationDeliveryController)).toBe('1');
  expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBe(true);
});

it('SHOULD validate the body AND pass the acks to the service', async () => {
  const body = { acks: [{ ackToken: 't', deliveryId: id, receivedAt: '2026-11-30T11:00:07Z' }] };

  await (await build()).ack(body);

  expect(serviceMock.ack).toHaveBeenCalledWith(body);
});

it.each([
  { body: { acks: [] }, label: 'no items' },
  {
    body: { acks: Array.from({ length: 51 }, () => ({ ackToken: 't', deliveryId: id })) },
    label: '51 items',
  },
  { body: { acks: [{ ackToken: 't', deliveryId: 'x' }] }, label: 'a non-uuid id' },
  {
    body: { acks: [{ ackToken: 't', deliveryId: id, receivedAt: 'yesterday' }] },
    label: 'a receivedAt that is not ISO',
  },
  { body: {}, label: 'no body' },
])('SHOULD reject $label as 400', async ({ body }) => {
  await expect((await build()).ack(body)).rejects.toBeInstanceOf(ValidationError);
  expect(serviceMock.ack).not.toHaveBeenCalled();
});
