import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { AckBodySchema } from '@api/notification/v1/dto/notification-device.dto';
import { ConfirmDeliveriesUseCase } from '@notification/application/use-case/ConfirmDeliveriesUseCase';

@Injectable()
export class NotificationDeliveryService {
  constructor(private readonly confirmDeliveriesUseCase: ConfirmDeliveriesUseCase) {}

  async ack(body: z.output<typeof AckBodySchema>): Promise<void> {
    await this.confirmDeliveriesUseCase.execute({
      acks: body.acks.map((ack) => ({
        ackToken: ack.ackToken,
        deliveryId: ack.deliveryId,
        receivedAt: ack.receivedAt ? new Date(ack.receivedAt) : undefined,
      })),
    });
  }
}
