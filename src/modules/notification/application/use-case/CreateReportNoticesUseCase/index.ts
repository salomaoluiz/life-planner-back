import { Inject } from '@nestjs/common';

import { dedupeKeyOf, NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { NotificationPreferences } from '@notification/domain/entity/NotificationPreferences';
import { INotificationRepository } from '@notification/domain/repository';
import { localMoment } from '@notification/domain/service/NotificationClock';
import { composeReport } from '@notification/domain/service/SummaryComposer';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface CreateReportNoticesInput {
  // The `ROUTINE_REPORT` items already filtered by enabled type and owners (the tick's job), one per owner and period.
  items: NotificationItemInput[];
  now: Date;
  preferences: NotificationPreferences;
}

// Spec 183 FR 21-23, decision 6: ONE SUMMARY-kind notice per report item (a family, or the personal routines), pushed at once: the
// summary step already runs at the user's summary time, never inside quiet hours. An item whose dedupe key the user already has
// creates nothing, so a retried tick never sends a report twice. It never sets `lastSummaryOn` (the daily summary does).
export class CreateReportNoticesUseCase implements UseCaseWithParams<
  CreateReportNoticesInput,
  number
> {
  constructor(
    @Inject('INotificationRepository') private readonly notices: INotificationRepository,
  ) {}

  async execute(input: CreateReportNoticesInput): Promise<number> {
    const { items, now, preferences } = input;

    if (items.length === 0) {
      return 0;
    }

    const { date } = localMoment(now, preferences.timeZone);
    const seen = new Set(
      await this.notices.findExistingKeys(
        preferences.userId,
        items.map((item) => dedupeKeyOf(item)),
      ),
    );
    let created = 0;

    for (const item of items) {
      const key = dedupeKeyOf(item);

      if (seen.has(key)) {
        continue;
      }

      seen.add(key);

      const composed = composeReport(item, preferences.locale);

      await this.notices.create(
        {
          body: composed.body,
          items: composed.items,
          kind: 'SUMMARY',
          localDate: date,
          pushAt: now,
          title: composed.title,
          userId: preferences.userId,
        },
        false,
      );
      created += 1;
    }

    return created;
  }
}
