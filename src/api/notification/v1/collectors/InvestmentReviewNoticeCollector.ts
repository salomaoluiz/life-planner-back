import { Injectable } from '@nestjs/common';

import { CollectRequest, INoticeCollector, stateOf } from '@api/notification/v1/collectors/types';
import { FindDueReviewsForOwnersUseCase } from '@investment/application/use-case/FindDueReviewsForOwnersUseCase';
import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';

const ROUTE = '/investments/reviews';

// Spec 141 FR 20: INVESTMENT_REVIEW_DUE for every asset due today or overdue in the owners with reviews on. The item
// is classified by its date like any notice, but the tick only puts it in the daily summary, never an urgent push.
@Injectable()
export class InvestmentReviewNoticeCollector implements INoticeCollector {
  constructor(private readonly findDueReviewsForOwnersUseCase: FindDueReviewsForOwnersUseCase) {}

  async collect(request: CollectRequest): Promise<NotificationItemInput[]> {
    if (request.owners.length === 0) {
      return [];
    }

    const due = await this.findDueReviewsForOwnersUseCase.execute({
      accessibleOwners: request.owners,
      localDate: request.localDate,
    });

    return due.map(
      (review): NotificationItemInput => ({
        dueDate: review.nextReviewOn,
        module: 'INVESTMENT',
        owner: review.owner,
        ownerId: review.ownerId,
        route: ROUTE,
        snapshot: {
          description: review.ticker ?? review.name,
          ownerName: request.ownerNames[review.ownerId],
        },
        sourceId: review.assetId,
        state: stateOf(review.nextReviewOn, request.localDate),
        type: 'INVESTMENT_REVIEW_DUE',
      }),
    );
  }
}
