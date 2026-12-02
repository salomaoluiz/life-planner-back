import { ConflictException, Inject, UnprocessableEntityException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  CLOSING_DRAFT_MAX_BYTES,
  SaveClosingDraftInput,
  SaveClosingDraftSchema,
} from '@stock/application/dto/Purchase';
import {
  closingConflict,
  isClosingLocked,
  loadWritablePurchase,
} from '@stock/application/service/PurchaseAccess';
import { PurchaseStatuses } from '@stock/domain/entity/PurchaseEntity';
import { IPurchaseRepository } from '@stock/domain/repository';

export interface SaveClosingDraftOutput {
  updatedAt: Date;
}

// Spec 138 FR 11: only the holder of a valid lock saves the draft; the save renews the lock.
export class SaveClosingDraftUseCase implements UseCaseWithParams<
  SaveClosingDraftInput,
  SaveClosingDraftOutput
> {
  constructor(
    @Inject('IPurchaseRepository')
    private readonly purchaseRepository: IPurchaseRepository,
  ) {}

  async execute(params: SaveClosingDraftInput): Promise<SaveClosingDraftOutput> {
    const input = validate(SaveClosingDraftSchema, params);
    const now = input.now ?? new Date();
    const purchase = await loadWritablePurchase(
      this.purchaseRepository,
      input.accessibleOwners,
      input.id,
    );

    if (![PurchaseStatuses.ENDED, PurchaseStatuses.OPEN].includes(purchase.status)) {
      throw new ConflictException({
        code: 'PURCHASE_NOT_OPEN',
        message: 'The purchase is not open',
      });
    }

    if (!isClosingLocked(purchase, now)) {
      throw new ConflictException({
        code: 'CLOSING_LOCK_REQUIRED',
        message: 'Take the closing lock before saving the draft',
      });
    }

    if (purchase.closingBy !== input.userId) {
      throw closingConflict(purchase, 'Someone else is closing this purchase');
    }

    if (Buffer.byteLength(JSON.stringify(input.draft)) > CLOSING_DRAFT_MAX_BYTES) {
      throw new UnprocessableEntityException({
        code: 'CLOSING_DRAFT_TOO_LARGE',
        message: 'The closing draft is too large',
      });
    }

    const updatedAt = await this.purchaseRepository.saveDraft(
      purchase.id,
      input.userId,
      input.draft,
      now,
    );

    return { updatedAt };
  }
}
