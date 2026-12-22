import { Inject } from '@nestjs/common';

import { GetInboxCountInput, GetInboxItemsSchema } from '@finance/application/dto/Inbox';
import { GoalItemsGate } from '@finance/application/service/GoalItemsGate';
import { narrowOwners } from '@finance/domain/entity/OwnerAccess';
import { IFinanceInboxRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 165 FR 35: how many OPEN items the caller has on the readable owners (menu badge and Home).
export class GetInboxCountUseCase implements UseCaseWithParams<GetInboxCountInput, number> {
  constructor(
    @Inject('IFinanceInboxRepository')
    private readonly inboxRepository: IFinanceInboxRepository,
    @Inject(GoalItemsGate) private readonly goalItemsGate: GoalItemsGate,
  ) {}

  async execute(params: GetInboxCountInput): Promise<number> {
    const input = validate(GetInboxItemsSchema, params);
    const owners = narrowOwners(input.accessibleOwners, input.ownerIds);

    if (owners.length === 0) {
      return 0;
    }

    // Spec 168 FR 17: a completed or reopened goal item changes the count.
    await this.goalItemsGate.run(owners);

    return this.inboxRepository.countOpenInboxItems(owners);
  }
}
