import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';

import { AckBodySchema } from '@api/notification/v1/dto/notification-device.dto';
import { NotificationDeliveryService } from '@api/notification/v1/notification-delivery.service';
import { Public } from '@shared/infra/http/decorators/Public';
import { validate } from '@shared/infra/validation';

// Spec 131 FR 3: public on purpose. The service worker has no session; it proves the delivery id with the HMAC token the
// push carried, so the route can only move that delivery to DELIVERED and reveals nothing (204 for any well-formed body).
@Controller({
  path: 'notifications/deliveries',
  version: '1',
})
export class NotificationDeliveryController {
  constructor(private readonly deliveryService: NotificationDeliveryService) {}

  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('ack')
  @Public()
  async ack(@Body() body: Record<string, unknown>): Promise<void> {
    await this.deliveryService.ack(validate(AckBodySchema, body));
  }
}
