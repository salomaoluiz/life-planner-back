import { Inject } from '@nestjs/common';

import { NotificationDeviceListItem } from '@notification/domain/entity/NotificationDevice';
import { INotificationDeviceRepository } from '@notification/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export class ListNotificationDevicesUseCase implements UseCaseWithParams<
  { userId: string },
  NotificationDeviceListItem[]
> {
  constructor(
    @Inject('INotificationDeviceRepository')
    private readonly repository: INotificationDeviceRepository,
  ) {}

  // Spec 131 FR 8: Web Push devices carry what their confirmations say; native devices are returned as before.
  async execute(input: { userId: string }): Promise<NotificationDeviceListItem[]> {
    const devices = await this.repository.findByUser(input.userId);
    const webIds = devices.filter((device) => device.provider === 'WEB_PUSH').map(({ id }) => id);

    if (webIds.length === 0) {
      return devices;
    }

    const statuses = await this.repository.findDeliveryStatus(webIds);
    const none = { hasDeliveries: false, lastDeliveredAt: null, unconfirmedSince: null };

    return devices.map((device) =>
      device.provider === 'WEB_PUSH'
        ? { ...device, delivery: statuses.get(device.id) ?? none }
        : device,
    );
  }
}
