import { Injectable } from '@nestjs/common';

import { CollectRequest, INoticeCollector, stateOf } from '@api/notification/v1/collectors/types';
import { GetInboxItemsUseCase } from '@finance/application/use-case/GetInboxItemsUseCase';
import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import { FinanceInboxSource } from '@finance/domain/enum';
import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { isLastDayOfMonth } from '@notification/domain/service/FinanceInboxNoticeCopy';
import { ownerKey } from '@notification/domain/service/NoticeFilter';

const ROUTE = '/financial/inbox';

// Spec 165 FR 36: FINANCE_INBOX is a summary-only line, one item per readable owner with open items. On the last day
// of the month the owner's OPEN reinvestment item of that month (when there is one) rides in the snapshot.
@Injectable()
export class FinanceInboxNoticeCollector implements INoticeCollector {
  constructor(private readonly getInboxItemsUseCase: GetInboxItemsUseCase) {}

  async collect(request: CollectRequest): Promise<NotificationItemInput[]> {
    if (request.mode === 'urgent' || request.owners.length === 0) {
      return [];
    }

    const items = await this.getInboxItemsUseCase.execute({
      accessibleOwners: request.owners,
    });
    const month = request.localDate.slice(0, 7);
    const lastDay = isLastDayOfMonth(request.localDate);
    const result: NotificationItemInput[] = [];

    for (const owner of request.owners) {
      const own = items.filter(
        (item) => item.owner === owner.owner && item.ownerId === owner.ownerId,
      );

      if (own.length === 0) {
        continue;
      }

      const reinvestment = lastDay ? reinvestmentOf(own, month) : undefined;
      const ownerName = request.ownerNames[owner.ownerId];

      result.push({
        dueDate: request.localDate,
        module: 'FINANCE',
        owner: owner.owner,
        ownerId: owner.ownerId,
        route: ROUTE,
        snapshot: {
          count: own.length,
          description: ownerName ?? 'To record',
          ownerName,
          ...(reinvestment
            ? { reinvestmentCents: reinvestment.amount, reinvestmentMonth: month }
            : {}),
        },
        sourceId: ownerKey(owner.owner, owner.ownerId),
        state: stateOf(request.localDate, request.localDate),
        type: 'FINANCE_INBOX',
      });
    }

    return result;
  }
}

function reinvestmentOf(
  items: FinanceInboxItemEntity[],
  month: string,
): FinanceInboxItemEntity | undefined {
  return items.find(
    (item) =>
      item.source === FinanceInboxSource.REINVESTMENT &&
      item.month !== null &&
      item.month.slice(0, 7) === month,
  );
}
