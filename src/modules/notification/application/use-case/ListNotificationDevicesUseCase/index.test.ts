import { mocks, setup } from './index.mocks';

const lastDeliveredAt = new Date('2026-11-30T11:02:00Z');

it('SHOULD list native devices as they are WITHOUT reading delivery status', async () => {
  mocks.notificationDeviceRepository.findByUser.mockResolvedValue([
    { id: 'd-1', provider: 'EXPO' },
  ]);

  expect(await setup.execute({ userId: 'user-1' })).toEqual([{ id: 'd-1', provider: 'EXPO' }]);
  expect(mocks.notificationDeviceRepository.findByUser).toHaveBeenCalledWith('user-1');
  expect(mocks.notificationDeviceRepository.findDeliveryStatus).not.toHaveBeenCalled();
});

it('SHOULD add the delivery status of the Web Push devices with ONE read (spec 131)', async () => {
  const status = { hasDeliveries: true, lastDeliveredAt, unconfirmedSince: null };
  mocks.notificationDeviceRepository.findByUser.mockResolvedValue([
    { id: 'd-1', provider: 'EXPO' },
    { id: 'd-2', provider: 'WEB_PUSH' },
    { id: 'd-3', provider: 'WEB_PUSH' },
  ]);
  mocks.notificationDeviceRepository.findDeliveryStatus.mockResolvedValue(
    new Map([['d-2', status]]),
  );

  expect(await setup.execute({ userId: 'user-1' })).toEqual([
    { id: 'd-1', provider: 'EXPO' },
    { delivery: status, id: 'd-2', provider: 'WEB_PUSH' },
    {
      delivery: { hasDeliveries: false, lastDeliveredAt: null, unconfirmedSince: null },
      id: 'd-3',
      provider: 'WEB_PUSH',
    },
  ]);
  expect(mocks.notificationDeviceRepository.findDeliveryStatus).toHaveBeenCalledTimes(1);
  expect(mocks.notificationDeviceRepository.findDeliveryStatus).toHaveBeenCalledWith([
    'd-2',
    'd-3',
  ]);
});
