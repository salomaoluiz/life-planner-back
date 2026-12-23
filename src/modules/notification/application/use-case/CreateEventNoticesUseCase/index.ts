import { Inject } from '@nestjs/common';

import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { NotificationPreferences } from '@notification/domain/entity/NotificationPreferences';
import { INotificationRepository } from '@notification/domain/repository';
import { localMoment, pushNotBefore } from '@notification/domain/service/NotificationClock';
import { composeEvent } from '@notification/domain/service/SummaryComposer';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface CreateEventNoticesInput {
  events: EventNotice[];
  now: Date;
}
export interface EventNotice {
  item: NotificationItemInput;
  // The preferences of the recipient (locale, time zone and quiet hours); `item.userIds` holds the recipient.
  preferences: NotificationPreferences;
}

// Spec 177 FR 19: write-time URGENT notices (a swap request, its answer, a direct change), created in the transaction of the
// write that caused them. One notice per event, never deduped with the tick. During quiet hours the notice is created at once
// and its pushes wait for the end of the window. Returns how many were created.
export class CreateEventNoticesUseCase implements UseCaseWithParams<
  CreateEventNoticesInput,
  number
> {
  constructor(
    @Inject('INotificationRepository') private readonly notices: INotificationRepository,
  ) {}

  async execute(input: CreateEventNoticesInput): Promise<number> {
    const { events, now } = input;

    for (const { item, preferences } of events) {
      const composed = composeEvent(item, preferences.locale);

      await this.notices.create(
        {
          body: composed.body,
          items: composed.items,
          kind: 'URGENT',
          localDate: localMoment(now, preferences.timeZone).date,
          pushAt: pushNotBefore(preferences, now),
          title: composed.title,
          userId: preferences.userId,
        },
        false,
      );
    }

    return events.length;
  }
}
