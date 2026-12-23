import { ForbiddenException, Injectable } from '@nestjs/common';

import { InboxUpcomingApi, UpcomingInboxQuery } from '@api/finance/v1/dto/inbox.dto';
import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import { toOwnerIds } from '@api/finance/v1/finance-query';
import { resolveFinancingContext } from '@api/finance/v1/financing.service';
import { GetUpcomingInboxItemsUseCase } from '@finance/application/use-case/GetUpcomingInboxItemsUseCase';

// Spec 172 section 7: `GET /finance/inbox/upcoming`, the "To record" items of the next months, computed on read.
@Injectable()
export class InboxUpcomingService {
  constructor(
    private readonly financeAccessService: FinanceAccessService,
    private readonly getUpcomingInboxItemsUseCase: GetUpcomingInboxItemsUseCase,
  ) {}

  async findAll(userId: string, query: UpcomingInboxQuery): Promise<InboxUpcomingApi> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const ownerIds = toOwnerIds(query.ownerId);
    const readable = new Set(accessibleOwners.map((access) => access.ownerId));

    // Unlike the list reads, an owner the caller cannot read is refused (FR 18).
    if (ownerIds?.some((ownerId) => !readable.has(ownerId))) {
      throw new ForbiddenException('Owner not readable');
    }

    const { locale, today } = resolveFinancingContext({ locale: query.locale, today: query.today });
    const result = await this.getUpcomingInboxItemsUseCase.execute({
      accessibleOwners,
      locale,
      months: query.months,
      originId: query.originId,
      ownerIds,
      source: query.source,
      today,
    });

    return {
      from: result.from,
      fxMissingCount: result.fxMissingCount,
      items: result.items,
      origins: result.origins,
      to: result.to,
      totals: result.totals,
    };
  }
}
