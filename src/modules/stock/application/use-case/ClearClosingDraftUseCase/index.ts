import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { ClearClosingDraftInput, ClearClosingDraftSchema } from '@stock/application/dto/Purchase';
import {
  closingConflict,
  isClosingLocked,
  loadWritablePurchase,
} from '@stock/application/service/PurchaseAccess';
import { IPurchaseRepository } from '@stock/domain/repository';

// Spec 138 FR 12/15: "Recomeçar fechamento" clears the draft; the lock holder, or anyone when no lock is valid.
export class ClearClosingDraftUseCase implements UseCaseWithParams<ClearClosingDraftInput, void> {
  constructor(
    @Inject('IPurchaseRepository')
    private readonly purchaseRepository: IPurchaseRepository,
  ) {}

  async execute(params: ClearClosingDraftInput): Promise<void> {
    const input = validate(ClearClosingDraftSchema, params);
    const now = input.now ?? new Date();
    const purchase = await loadWritablePurchase(
      this.purchaseRepository,
      input.accessibleOwners,
      input.id,
    );

    if (isClosingLocked(purchase, now) && purchase.closingBy !== input.userId) {
      throw closingConflict(purchase, 'Someone else is closing this purchase');
    }

    await this.purchaseRepository.clearDraft(purchase.id);
  }
}
