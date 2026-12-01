import { Inject } from '@nestjs/common';

import { INotificationRepository } from '@notification/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { IAckSigner } from '@shared/infra/ack-token/types';

export interface ConfirmDeliveriesInput {
  acks: { ackToken: string; deliveryId: string; receivedAt?: Date }[];
  now?: Date;
}

// Spec 131 FR 3: the service worker confirms what it received. Items with a bad token are dropped silently (the route
// answers 204 for everything well-formed); the rest moves SENT -> DELIVERED in one statement. Returns how many were confirmed.
export class ConfirmDeliveriesUseCase implements UseCaseWithParams<ConfirmDeliveriesInput, number> {
  constructor(
    @Inject('INotificationRepository') private readonly notices: INotificationRepository,
    @Inject('IAckSigner') private readonly ackSigner: IAckSigner,
  ) {}

  async execute(input: ConfirmDeliveriesInput): Promise<number> {
    const now = input.now ?? new Date();
    const valid = new Map<string, Date>();

    for (const ack of input.acks) {
      if (!valid.has(ack.deliveryId) && this.ackSigner.verify(ack.deliveryId, ack.ackToken)) {
        valid.set(ack.deliveryId, ack.receivedAt ?? now);
      }
    }

    if (valid.size === 0) {
      return 0;
    }

    return this.notices.confirmDeliveries(
      [...valid].map(([deliveryId, receivedAt]) => ({ deliveryId, receivedAt })),
      now,
    );
  }
}
