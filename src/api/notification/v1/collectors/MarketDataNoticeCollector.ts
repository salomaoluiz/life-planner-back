import { Injectable } from '@nestjs/common';

import { CollectRequest, INoticeCollector } from '@api/notification/v1/collectors/types';
import { GetMarketDataNoticesUseCase } from '@investment/application/use-case/GetMarketDataNoticesUseCase';
import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const ROUTE = '/settings/investments/data-sources';

// Spec 132 FR 21-22: MARKET_DATA_SOURCE items for every owner that holds an active asset with a ticker. They are
// always DUE_TODAY (an urgent notice of the day), keyed by reason and period, so a reason pushes once per day.
@Injectable()
export class MarketDataNoticeCollector implements INoticeCollector {
  constructor(private readonly getMarketDataNoticesUseCase: GetMarketDataNoticesUseCase) {}

  async collect(request: CollectRequest): Promise<NotificationItemInput[]> {
    if (request.owners.length === 0) {
      return [];
    }

    const { investorOwners, notices } = await this.getMarketDataNoticesUseCase.execute({
      accessibleOwners: request.owners,
      localDate: request.localDate,
    });

    return investorOwners.flatMap((owner) =>
      notices.map(
        (notice): NotificationItemInput => ({
          dueDate: request.localDate,
          module: 'INVESTMENT',
          owner: owner.owner as OwnerType,
          ownerId: owner.ownerId,
          route: ROUTE,
          snapshot: {
            count: notice.count,
            description: notice.reason,
            ownerName: request.ownerNames[owner.ownerId],
            percent: notice.percent,
            reason: notice.reason,
            resetsOn: notice.resetsOn,
          },
          sourceId: notice.sourceId,
          state: 'DUE_TODAY',
          type: 'MARKET_DATA_SOURCE',
        }),
      ),
    );
  }
}
