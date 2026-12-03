import { ConflictException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { ClosingLockInput, ClosingLockSchema } from '@stock/application/dto/Purchase';
import {
  closingConflict,
  closingExpiresAt,
  isClosingLocked,
  loadWritablePurchase,
} from '@stock/application/service/PurchaseAccess';
import { PurchaseStatuses } from '@stock/domain/entity/PurchaseEntity';
import { IPurchaseRepository } from '@stock/domain/repository';

export interface ClosingLockOutput {
  closingAt?: Date;
  closingBy?: { id: string; name: string };
  expiresAt?: Date;
}

// Spec 138 FR 1-6 (fix of 120 FR 30): one closer at a time; the lock lasts 3 minutes, is renewed by the heartbeat and
// every closing request, belongs to the user (any device) and another member may take it over.
export class ClosingLockUseCase implements UseCaseWithParams<ClosingLockInput, ClosingLockOutput> {
  constructor(
    @Inject('IPurchaseRepository')
    private readonly purchaseRepository: IPurchaseRepository,
  ) {}

  async execute(params: ClosingLockInput): Promise<ClosingLockOutput> {
    const input = validate(ClosingLockSchema, params);
    const now = input.now ?? new Date();
    const purchase = await loadWritablePurchase(
      this.purchaseRepository,
      input.accessibleOwners,
      input.id,
    );

    if (input.release) {
      if (purchase.closingBy === input.userId) {
        await this.purchaseRepository.setClosing(purchase.id, null, now, input.deviceId);
      }

      return {};
    }

    if (![PurchaseStatuses.ENDED, PurchaseStatuses.OPEN].includes(purchase.status)) {
      throw new ConflictException({
        code: 'PURCHASE_NOT_OPEN',
        message: 'The purchase is not open',
      });
    }

    if (isClosingLocked(purchase, now) && purchase.closingBy !== input.userId && !input.takeOver) {
      throw closingConflict(purchase, 'Someone is already closing this purchase');
    }

    const locked = await this.purchaseRepository.setClosing(
      purchase.id,
      input.userId,
      now,
      input.deviceId,
    );

    return {
      closingAt: locked.closingAt,
      closingBy: { id: input.userId, name: locked.closingByName ?? '' },
      expiresAt: closingExpiresAt(locked),
    };
  }
}
