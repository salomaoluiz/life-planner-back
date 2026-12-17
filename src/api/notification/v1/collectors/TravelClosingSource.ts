import { Injectable } from '@nestjs/common';

import { CollectRequest, INoticeCollector } from '@api/notification/v1/collectors/types';
import { FindEstimatedInvoiceNoticesUseCase } from '@finance/application/use-case/FindEstimatedInvoiceNoticesUseCase';
import { buildInvoiceFor } from '@finance/domain/service/InvoiceCalculator';
import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { addDaysToDate } from '@notification/domain/service/NotificationClock';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { closingPath } from '@travel/domain/service/TripNoticeItems';

// Spec 163 FR 23, 24: summary-only lines "<card> invoice closed: check N expenses" on the closing date of a card invoice
// that holds estimated rows of a trip, and "… is due on <day>: N still estimated" 3 days before the due date. Reads the
// groups in ONE query for the users of the run and never states an amount.
const DUE_LEAD_DAYS = 3;

function eventOf(
  invoice: { closingDate: string; dueDate: string },
  today: string,
): 'CLOSED' | 'DUE' | null {
  if (invoice.closingDate === today) {
    return 'CLOSED';
  }

  return addDaysToDate(invoice.dueDate, -DUE_LEAD_DAYS) === today ? 'DUE' : null;
}

@Injectable()
export class TravelClosingSource implements INoticeCollector {
  constructor(
    private readonly findEstimatedInvoiceNoticesUseCase: FindEstimatedInvoiceNoticesUseCase,
  ) {}

  async collect(request: CollectRequest): Promise<NotificationItemInput[]> {
    if (request.mode === 'urgent' || !request.userIds || request.userIds.length === 0) {
      return [];
    }

    const notices = await this.findEstimatedInvoiceNoticesUseCase.execute({
      userIds: request.userIds,
    });
    const items: NotificationItemInput[] = [];

    for (const notice of notices) {
      const invoice = buildInvoiceFor(
        {
          closingDay: notice.closingDay,
          createdAt: new Date(0),
          dueDay: notice.dueDay,
          limit: 0,
        },
        notice.invoiceMonth,
        [],
        [],
        request.localDate,
      );
      const event = eventOf(invoice, request.localDate);

      if (!event) {
        continue;
      }

      items.push({
        dueDate: request.localDate,
        module: 'TRAVEL',
        owner: OwnerType.USER,
        ownerId: notice.recipientIds[0],
        route: closingPath(notice.tripId),
        snapshot: {
          cardName: notice.cardTitle,
          count: notice.count,
          description: notice.tripName,
          dueDay: invoice.dueDate.slice(8, 10).replace(/^0/, ''),
          offsetKey: event,
          tripId: notice.tripId,
          tripName: notice.tripName,
        },
        sourceId: `${notice.tripId}:${notice.creditCardId}:${notice.invoiceMonth}:${event}`,
        state: 'DUE_TODAY',
        type: 'TRAVEL_CLOSING',
        userIds: notice.recipientIds,
      });
    }

    return items;
  }
}
