import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { NotificationLocale, NotificationType } from '@notification/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface CollectRequest {
  // The user's local date (FR 8): items are classified against it.
  localDate: string;
  // Display name of each family (by id), for the snapshot.
  ownerNames: Record<string, string>;
  // Spec 183: the notice types each user of the group turned off (a collector skips a user whose type is off).
  disabledTypesByUser?: Record<string, NotificationType[]>;
  // Spec 157: which step asks (urgent travel items are only built by the urgent step, so a crossing is never consumed twice).
  mode?: 'summary' | 'urgent';
  // Spec 157: the local minute of each user of the group (the daily expenses notice waits for 20:00).
  localMinutes?: Record<string, number>;
  // Spec 180: the language and the time zone of each user of the group (a routine line is composed per user).
  locales?: Record<string, NotificationLocale>;
  // Spec 180: the instant of the tick, so a collector that reads "mine" per user derives each user's own clock from it.
  now?: Date;
  // The union of the owners of a page of users (FR 29), archived families already left out.
  owners: { owner: OwnerType; ownerId: string }[];
  // Spec 180: the owners of EACH user of the group ("mine" is per user: their personal routines and the families they follow).
  ownersByUser?: Record<string, { owner: OwnerType; ownerId: string }[]>;
  timeZones?: Record<string, string>;
  // Spec 157: the users the request is about (travel items are per traveler, not per owner).
  userIds?: string[];
}

// Spec 124 FR 30: a module teaches the generic service its notice types with a collector. The service only sees items.
export interface INoticeCollector {
  collect(request: CollectRequest): Promise<NotificationItemInput[]>;
}

export function stateOf(date: string, today: string): NotificationItemInput['state'] {
  if (date < today) {
    return 'OVERDUE';
  }

  return date === today ? 'DUE_TODAY' : 'UPCOMING';
}

// Spec 157 FR 4: a module that knows timed events teaches the tick its reminders with a source. The notification module
// stays generic: it asks for the candidate users, then for the reminders of the users whose preferences it loaded.
export interface INotificationReminderSource {
  candidateUserIds(now: Date): Promise<string[]>;
  remind(users: ReminderUser[], now: Date): Promise<ReminderInput[]>;
}
export interface ReminderInput {
  // True when the quiet hours moved `fireAt` earlier (the text says so).
  anticipated: boolean;
  // The instant the notice is created: the event minus the lead time, or 5 minutes before the quiet window.
  fireAt: Date;
  item: NotificationItemInput;
  userId: string;
}
export interface ReminderUser {
  locale: string;
  quietEndMinute: number;
  quietStartMinute: number;
  timeZone: string;
  userId: string;
}
