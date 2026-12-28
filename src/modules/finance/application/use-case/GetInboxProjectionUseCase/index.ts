import { Inject } from '@nestjs/common';

import {
  GetInboxProjectionInput,
  GetInboxProjectionSchema,
} from '@finance/application/dto/GetInboxProjection';
import { GoalItemsGate } from '@finance/application/service/GoalItemsGate';
import { GetUpcomingInboxItemsUseCase } from '@finance/application/use-case/GetUpcomingInboxItemsUseCase';
import { narrowOwners } from '@finance/domain/entity/OwnerAccess';
import { DEFAULT_CURRENCY } from '@finance/domain/enum/Currency';
import { IFinanceInboxRepository } from '@finance/domain/repository';
import { monthsBetween } from '@finance/domain/service/FinancingSchedule';
import {
  InboxProjectionItem,
  toProjectionItems,
  toUpcomingProjectionItem,
} from '@finance/domain/service/InboxProjection';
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
    @Inject(GetUpcomingInboxItemsUseCase)
    private readonly getUpcomingInboxItemsUseCase: GetUpcomingInboxItemsUseCase,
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

    const projected = toProjectionItems(items, input.today);
    const months = upcomingMonthsOf(input.today, input.until);

    // Spec 172 FR 16: zero extra reads unless the request reaches a month after the current one.
    if (!input.includeUpcoming || months === 0) {
      return projected;
    }

    const upcoming = await this.getUpcomingInboxItemsUseCase.execute({
      accessibleOwners: input.accessibleOwners,
      locale: input.locale,
      months,
      ownerIds: input.ownerIds,
      today: input.today,
    });

    return [
      ...projected,
      ...upcoming.items.map((item) => toUpcomingProjectionItem(item, input.today)),
    ];
  }
}

// Months after the current one the request reaches (0 = none), at most the 12 of the upcoming horizon.
function upcomingMonthsOf(today: string, until: string | undefined): number {
  if (!until) {
    return 0;
  }

  return Math.min(12, Math.max(0, monthsBetween(today.slice(0, 7), until.slice(0, 7))));
}
