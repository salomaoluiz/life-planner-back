import {
  ConflictException,
  Inject,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { AssertGoalItemInput, AssertGoalItemSchema } from '@finance/application/dto/Goal';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { INBOX_ITEM_NOT_OPEN } from '@finance/application/use-case/DiscardInboxItemUseCase';
import { hasOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { FinanceInboxSource, FinanceInboxStatus } from '@finance/domain/enum';
import { IFinanceInboxRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export const INBOX_ITEM_KIND_MISMATCH = 'INBOX_ITEM_KIND_MISMATCH';

// Spec 168 FR 17: a transfer or an investment operation may be recorded from a GOAL item that the caller can write and
// that is still OPEN; an operation must be a BUY. Returns the goal to recalculate. The item is never marked recorded
// here: the recalculation completes it when the month is full.
export class AssertGoalItemUseCase implements UseCaseWithParams<AssertGoalItemInput, string> {
  constructor(
    @Inject('IFinanceInboxRepository') private readonly inboxRepository: IFinanceInboxRepository,
  ) {}

  async execute(params: AssertGoalItemInput): Promise<string> {
    const input = validate(AssertGoalItemSchema, params);
    const item = await this.inboxRepository.findInboxItemById(input.id);

    if (
      !item ||
      !hasOwnerAccess(input.accessibleOwners, { owner: item.owner, ownerId: item.ownerId })
    ) {
      throw new NotFoundException();
    }

    ensureOwnerWritable(input.accessibleOwners, item);

    if (item.source !== FinanceInboxSource.GOAL || item.goalId === null) {
      throw new UnprocessableEntityException({
        code: INBOX_ITEM_KIND_MISMATCH,
        message: 'This item is not a goal item',
        statusCode: 422,
      });
    }
    if (input.operation === 'OTHER') {
      throw new UnprocessableEntityException({
        code: INBOX_ITEM_KIND_MISMATCH,
        message: 'A goal item is recorded by a BUY operation or a transfer',
        statusCode: 422,
      });
    }
    if (item.status !== FinanceInboxStatus.OPEN) {
      throw new ConflictException({
        code: INBOX_ITEM_NOT_OPEN,
        message: 'This item was already recorded or discarded',
        statusCode: 409,
      });
    }

    return item.goalId;
  }
}
