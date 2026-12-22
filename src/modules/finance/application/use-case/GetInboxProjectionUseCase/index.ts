import { Inject } from '@nestjs/common';

import {
  GetInboxProjectionInput,
  GetInboxProjectionSchema,
} from '@finance/application/dto/GetInboxProjection';
import { GoalItemsGate } from '@finance/application/service/GoalItemsGate';
import { narrowOwners } from '@finance/domain/entity/OwnerAccess';
import { DEFAULT_CURRENCY } from '@finance/domain/enum/Currency';
import { IFinanceInboxRepository } from '@finance/domain/repository';
import { InboxProjectionItem, toProjectionItems } from '@finance/domain/service/InboxProjection';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 166: ONE read of the OPEN items of the readable owners per request, placed on their counting date. "All" skips
// archived families like every finance read (narrowOwners); a non-BRL view and `includeInbox: false` read nothing.
export class GetInboxProjectionUseCase implements UseCaseWithParams<
  GetInboxProjectionInput,
  InboxProjectionItem[]
> {
  constructor(
    @Inject('IFinanceInboxRepository')
    private readonly inboxRepository: IFinanceInboxRepository,
    @Inject(GoalItemsGate) private readonly goalItemsGate: GoalItemsGate,
  ) {}

  async execute(params: GetInboxProjectionInput): Promise<InboxProjectionItem[]> {
    const input = validate(GetInboxProjectionSchema, params);

    if (input.includeInbox === false || (input.currency && input.currency !== DEFAULT_CURRENCY)) {
      return [];
    }

    const owners = narrowOwners(input.accessibleOwners, input.ownerIds);

    if (owners.length === 0) {
      return [];
    }

    // Spec 168 FR 17: the 166 figures count the goal items, which follow the inflows.
    await this.goalItemsGate.run(owners, input.today);

    const items = await this.inboxRepository.findOpenInboxItems(owners);

    return toProjectionItems(items, input.today);
  }
}
