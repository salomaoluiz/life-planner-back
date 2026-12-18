import { ConflictException, Inject, NotFoundException } from '@nestjs/common';

import { InboxItemScopeInput, InboxItemScopeSchema } from '@finance/application/dto/Inbox';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import { hasOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { FinanceInboxStatus } from '@finance/domain/enum';
import { IFinanceInboxRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export const INBOX_ITEM_NOT_DISCARDED = 'INBOX_ITEM_NOT_DISCARDED';

// Spec 165 FR 8: Undo of a discard. Only a DISCARDED item comes back, as OPEN, clearing the discard fields.
export class RestoreInboxItemUseCase implements UseCaseWithParams<
  InboxItemScopeInput,
  FinanceInboxItemEntity
> {
  constructor(
    @Inject('IFinanceInboxRepository')
    private readonly inboxRepository: IFinanceInboxRepository,
  ) {}

  async execute(params: InboxItemScopeInput): Promise<FinanceInboxItemEntity> {
    const input = validate(InboxItemScopeSchema, params);
    const item = await this.inboxRepository.findInboxItemById(input.id);

    if (
      !item ||
      !hasOwnerAccess(input.accessibleOwners, { owner: item.owner, ownerId: item.ownerId })
    ) {
      throw new NotFoundException();
    }

    ensureOwnerWritable(input.accessibleOwners, item);

    if (item.status !== FinanceInboxStatus.DISCARDED) {
      throw new ConflictException({
        code: INBOX_ITEM_NOT_DISCARDED,
        message: 'This item is not discarded',
        statusCode: 409,
      });
    }

    return this.inboxRepository.updateInboxItem(item.id, {
      discardedAmount: null,
      discardedAt: null,
      discardedBy: null,
      status: FinanceInboxStatus.OPEN,
    });
  }
}
