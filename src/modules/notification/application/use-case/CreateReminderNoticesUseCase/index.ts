import { Inject } from '@nestjs/common';

import { dedupeKeyOf, NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { NotificationPreferences } from '@notification/domain/entity/NotificationPreferences';
import { INotificationRepository } from '@notification/domain/repository';
import { localMoment } from '@notification/domain/service/NotificationClock';
import { composeReminder } from '@notification/domain/service/SummaryComposer';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface CreateReminderNoticesInput {
  now: Date;
  preferences: NotificationPreferences;
  // The reminders already filtered by window, enabled types, owners and quiet hours (the tick's job).
  reminders: NotificationItemInput[];
}

// Spec 157 FR 4, 12: one REMINDER notice per reminder whose dedupe key the user does not have yet. Its pushes leave at once:
// the quiet-hours rule already moved the reminder earlier, so it is never held back. Returns how many were created.
export class CreateReminderNoticesUseCase implements UseCaseWithParams<
  CreateReminderNoticesInput,
  number
> {
  constructor(
    @Inject('INotificationRepository') private readonly notices: INotificationRepository,
  ) {}

  async execute(input: CreateReminderNoticesInput): Promise<number> {
    const { now, preferences, reminders } = input;

    if (reminders.length === 0) {
      return 0;
    }

    const { date } = localMoment(now, preferences.timeZone);
    const existing = await this.notices.findExistingKeys(
      preferences.userId,
      reminders.map((reminder) => dedupeKeyOf(reminder)),
    );
    const seen = new Set(existing);
    let created = 0;

    for (const reminder of reminders) {
      const key = dedupeKeyOf(reminder);

      if (seen.has(key)) {
        continue;
      }
      seen.add(key);

      const composed = composeReminder(reminder, preferences.locale, date);

      await this.notices.create(
        {
          body: composed.body,
          items: composed.items,
          kind: 'REMINDER',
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
