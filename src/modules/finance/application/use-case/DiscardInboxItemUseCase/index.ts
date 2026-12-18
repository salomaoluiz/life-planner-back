import { ConflictException, Inject, NotFoundException } from '@nestjs/common';

import { DiscardInboxItemInput, DiscardInboxItemSchema } from '@finance/application/dto/Inbox';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import { hasOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { FinanceInboxStatus } from '@finance/domain/enum';
import { IFinanceInboxRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export const INBOX_ITEM_NOT_OPEN = 'INBOX_ITEM_NOT_OPEN';

// Spec 165 FR 8/9: an OPEN item becomes DISCARDED. The amount it had is kept in `discardedAmount`, so a reinvestment
// top-up knows the amount it has to exceed to come back for that month.
export class DiscardInboxItemUseCase implements UseCaseWithParams<
  DiscardInboxItemInput,
  FinanceInboxItemEntity
> {
  constructor(
    @Inject('IFinanceInboxRepository')
    private readonly inboxRepository: IFinanceInboxRepository,
  ) {}

  async execute(params: DiscardInboxItemInput): Promise<FinanceInboxItemEntity> {
    const input = validate(DiscardInboxItemSchema, params);
    const item = await this.inboxRepository.findInboxItemById(input.id);

    if (
      !item ||
      !hasOwnerAccess(input.accessibleOwners, { owner: item.owner, ownerId: item.ownerId })
    ) {
      throw new NotFoundException();
    }

    ensureOwnerWritable(input.accessibleOwners, item);

    if (item.status !== FinanceInboxStatus.OPEN) {
      throw new ConflictException({
        code: INBOX_ITEM_NOT_OPEN,
        message: 'This item was already recorded or discarded',
        statusCode: 409,
      });
    }

    return this.inboxRepository.updateInboxItem(item.id, {
      discardedAmount: item.amount,
      discardedAt: new Date(),
      discardedBy: input.userId,
      status: FinanceInboxStatus.DISCARDED,
    });
  }
}
