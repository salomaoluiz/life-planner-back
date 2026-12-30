import { Inject } from '@nestjs/common';

import { INotificationRepository } from '@notification/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface DropStaleSwapDeliveriesInput {
  now: Date;
  // The subset of request ids that is still OPEN and not expired (the routine module answers it).
  openIds: (ids: string[]) => Promise<string[]>;
}

// How many request pushes one tick looks at (the rest wait for the next tick).
const LIMIT = 500;

// Spec 177 FR 19: a request push delivered after the request stopped being OPEN is dropped. The PENDING deliveries of
// `REQUEST` notices whose request is not open any more become INVALID (`REQUEST_CLOSED`) before the deliveries are sent.
export class DropStaleSwapDeliveriesUseCase implements UseCaseWithParams<
  DropStaleSwapDeliveriesInput,
  number
> {
  constructor(
    @Inject('INotificationRepository') private readonly notices: INotificationRepository,
  ) {}

  async execute(input: DropStaleSwapDeliveriesInput): Promise<number> {
    const pending = await this.notices.findPendingSwapRequestDeliveries(LIMIT);

    if (pending.length === 0) {
      return 0;
    }

    const open = new Set(await input.openIds([...new Set(pending.map((row) => row.requestId))]));
    const stale = pending.filter((row) => !open.has(row.requestId));

    await this.notices.updateDeliveries(
      stale.map((row) => ({ error: 'REQUEST_CLOSED', id: row.deliveryId, status: 'INVALID' })),
    );

    return stale.length;
  }
}
