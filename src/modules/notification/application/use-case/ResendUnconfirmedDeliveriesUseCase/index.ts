import { Inject } from '@nestjs/common';

import { ResendCandidate, ResendUpdate } from '@notification/domain/entity/NotificationEntity';
import {
  INotificationDeviceRepository,
  INotificationRepository,
} from '@notification/domain/repository';
import {
  DELIVERY_BATCH_LIMIT,
  MAX_RESENDS,
  nextResendAt,
  WEB_PARALLEL,
} from '@notification/domain/service/DeliveryRetry';
import { decideResend } from '@notification/domain/service/ResendDecision';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { IAckSigner } from '@shared/infra/ack-token/types';
import { IPushSender } from '@shared/infra/push/types';

export interface ResendUnconfirmedDeliveriesResult {
  dropped: number;
  invalid: number;
  resent: number;
  retried: number;
}

// Spec 131 FR 5, 6 (tick step `resends`): sends again a Web Push that no device confirmed, with the same payload, the same
// `notificationId` tag and the same delivery id (the token is derived from it). A delivery whose notice is confirmed, read,
// followed by an app open, from another day or due inside quiet hours leaves the queue without being sent. A send that
// fails (429/5xx/network) still counts as a resend and never turns the delivery into FAILED; 404/410 deletes the device.
// Logs nothing: the tick logs the counts.
export class ResendUnconfirmedDeliveriesUseCase implements UseCaseWithParams<
  { now?: Date } | undefined,
  ResendUnconfirmedDeliveriesResult
> {
  constructor(
    @Inject('INotificationRepository') private readonly notices: INotificationRepository,
    @Inject('INotificationDeviceRepository')
    private readonly devices: INotificationDeviceRepository,
    @Inject('IPushSender') private readonly push: IPushSender,
    @Inject('IAckSigner') private readonly ackSigner: IAckSigner,
  ) {}

  async execute(input?: { now?: Date }): Promise<ResendUnconfirmedDeliveriesResult> {
    const now = input?.now ?? new Date();
    const due = await this.notices.findDueResends(now, DELIVERY_BATCH_LIMIT);
    const result: ResendUnconfirmedDeliveriesResult = {
      dropped: 0,
      invalid: 0,
      resent: 0,
      retried: 0,
    };
    const updates: ResendUpdate[] = [];
    const goneDevices = new Set<string>();
    const toSend: ResendCandidate[] = [];

    for (const candidate of due) {
      if (decideResend(candidate, now) === 'SEND') {
        toSend.push(candidate);
      } else {
        result.dropped += 1;
        updates.push({
          id: candidate.delivery.id,
          nextAttemptAt: now,
          resendCount: MAX_RESENDS,
          sent: false,
        });
      }
    }

    for (let start = 0; start < toSend.length; start += WEB_PARALLEL) {
      const batch = toSend.slice(start, start + WEB_PARALLEL);
      const outcomes = await Promise.all(batch.map(async (candidate) => this.send(candidate)));

      batch.forEach(({ delivery, resendCount }, index) => {
        const outcome = outcomes[index];

        if ('gone' in outcome) {
          result.invalid += 1;
          goneDevices.add(delivery.deviceId);

          return;
        }

        result[outcome.ok ? 'resent' : 'retried'] += 1;
        updates.push({
          id: delivery.id,
          nextAttemptAt: nextResendAt(resendCount + 1, now) ?? now,
          resendCount: resendCount + 1,
          sent: outcome.ok,
        });
      });
    }

    await this.notices.applyResends(updates, now);

    if (goneDevices.size > 0) {
      await this.devices.deleteMany([...goneDevices]);
    }

    return result;
  }

  private async send({ delivery }: ResendCandidate): Promise<{ gone: true } | { ok: boolean }> {
    const result = await this.push.sendWeb(
      {
        auth: delivery.webAuth ?? '',
        endpoint: delivery.token,
        p256dh: delivery.webP256dh ?? '',
      },
      {
        body: delivery.body,
        data: {
          ackToken: this.ackSigner.sign(delivery.id),
          deliveryId: delivery.id,
          notificationId: delivery.notificationId,
          route: delivery.route,
        },
        title: delivery.title,
      },
    );

    return 'gone' in result ? { gone: true } : { ok: 'ok' in result };
  }
}
