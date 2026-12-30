import { Inject } from '@nestjs/common';

import { dedupeKeyOf, NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { NotificationPreferences } from '@notification/domain/entity/NotificationPreferences';
import { INotificationRepository } from '@notification/domain/repository';
import { localMoment } from '@notification/domain/service/NotificationClock';
import {
  ComposedNotice,
  composeReminder,
  composeRoutineGroup,
  composeUrgent,
} from '@notification/domain/service/SummaryComposer';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface CreateReminderNoticesInput {
  now: Date;
  preferences: NotificationPreferences;
  // The reminders already filtered by window, enabled types, owners and quiet hours (the tick's job).
  reminders: NotificationItemInput[];
}

// Spec 157 FR 4, 12: one REMINDER notice per reminder whose dedupe key the user does not have yet. Its pushes leave at once:
// the quiet-hours rule already moved the reminder earlier, so it is never held back. Spec 180: reminders that share a
// `groupKey` become ONE notice with one item per occurrence (an item whose key exists is left out of the group, a group with
// none left creates nothing), `ROUTINE_ALERT` items make an URGENT notice (also pushed at once). Returns how many were created.
export class CreateReminderNoticesUseCase implements UseCaseWithParams<
  CreateReminderNoticesInput,
  number
> {
  constructor(
    @Inject('INotificationRepository') private readonly notices: INotificationRepository,
  ) {}

  private compose(
    items: NotificationItemInput[],
    preferences: NotificationPreferences,
    date: string,
  ): ComposedNotice {
    const [first] = items;

    if (first.groupKey !== undefined) {
      return composeRoutineGroup(
        items,
        preferences.locale,
        first.type === 'ROUTINE_ALERT' ? 'LATE' : 'REMINDER',
      );
    }

    return first.type === 'ROUTINE_ALERT'
      ? composeUrgent(first, preferences.locale)
      : composeReminder(first, preferences.locale, date);
  }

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
    // Insertion order: a single reminder is a group of one.
    const groups = new Map<string, NotificationItemInput[]>();

    for (const reminder of reminders) {
      const key = dedupeKeyOf(reminder);

      if (seen.has(key)) {
        continue;
      }
      seen.add(key);

      const group = reminder.groupKey ?? `single:${key}`;

      groups.set(group, [...(groups.get(group) ?? []), reminder]);
    }

    let created = 0;

    for (const items of groups.values()) {
      const composed = this.compose(items, preferences, date);

      await this.notices.create(
        {
          body: composed.body,
          items: composed.items,
          kind: items[0].type === 'ROUTINE_ALERT' ? 'URGENT' : 'REMINDER',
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
