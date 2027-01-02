import {
  NotificationItemState,
  NotificationModule,
  NotificationType,
} from '@notification/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 124 FR 20: what the center shows without reading stock or finance.
export interface NotificationSnapshot {
  accountName?: string;
  cardName?: string;
  count?: number;
  currency?: string;
  description: string;
  location?: string;
  ownerName?: string;
  // Spec 132 FR 21: `MARKET_DATA_SOURCE` notices carry the reason and its numbers instead of a name.
  percent?: number;
  quantity?: number;
  reason?: 'BRAPI_EXHAUSTED' | 'BRAPI_RESERVED' | 'CLOSE_MISSING';
  resetsOn?: string;
  unit?: string;
  valueCents?: number;
  // Spec 157: what a travel notice shows without reading the trip again.
  anticipated?: boolean;
  bookingId?: string;
  bookingKind?: string;
  code?: string;
  // Spec 157 FR 11: the instant of the event (ISO), so a resend stops once it has passed.
  event?: 'END' | 'EVE' | 'START';
  eventAt?: string;
  eventLocal?: string;
  labels?: string[];
  // Positions of `labels` whose checklist item is late (FR 13).
  labelsLate?: number[];
  more?: number;
  offsetKey?: string;
  tripId?: string;
  tripName?: string;
  // Spec 162 FR 17: the rate alert text parts (the left amount is formatted by the source, never another person's).
  // Spec 163 FR 24: the due day of the invoice in a `TRAVEL_CLOSING` due notice.
  currencyName?: string;
  dueDay?: string;
  left?: string;
  rate?: string;
  // Spec 158 FR 27: the weather sentence of the eve of the trip.
  weather?: { city: string; max: number; min: number; rain: 'LIKELY' | 'POSSIBLE' | 'UNLIKELY' };
  // Spec 165 FR 36: on the last day of the month the open reinvestment item of that month, in cents.
  reinvestmentCents?: number;
  reinvestmentMonth?: string;
  // Spec 177 FR 19: what a routine swap notice shows (the text is composed when it is created, in the recipient's locale).
  actorName?: string;
  requestId?: string;
  swapEvent?: 'ACCEPTED' | 'CHANGED' | 'REFUSED' | 'REQUEST' | 'TAKEN';
  swapKind?: 'PASS' | 'SWAP';
  taskName?: string;
  theirsName?: string;
  when?: string;
  yoursName?: string;
  // Spec 189 FR 25: what a routine points notice shows (the text is composed when it is created, in the recipient's locale).
  goalMonth?: string;
  pointsEvent?: 'CONFIRMED' | 'GOAL_REACHED' | 'REFUSED' | 'REQUEST';
  pointsValue?: number;
  refuseReason?: string;
  rewardName?: string;
  // Spec 190 FR 19-20: a comment notice: the excerpt, `mentioned` (the recipient is mentioned in any folded comment), `count`
  // (above) and the ids of the folded comments (so a deleted comment leaves the pending notice).
  commentIds?: string[];
  excerpt?: string;
  // The locale the text was composed in, so a pending notice is recomposed in the same language.
  locale?: 'en-US' | 'pt-BR';
  mentioned?: boolean;
  // Spec 180: what a routine notice shows without reading the routine again (the push text is composed when it is created,
  // the center renders from these fields in the app language). `labels` and `more` carry the task names (with the time of an
  // exact-time one) of a summary line, `count` the tasks of the line or of a grouped push, `timed` how many have a time.
  lastChance?: boolean;
  memberId?: string;
  memberName?: string;
  missedDates?: string[];
  mode?: 'ASSIGNEE' | 'ROTATION';
  partnerName?: string;
  routineEvent?:
    | 'DAY_HABITS'
    | 'DAY_OVERDUE'
    | 'DAY_TODAY'
    | 'LATE'
    | 'REMINDER'
    | 'REPORT'
    | 'TURN';
  // Spec 191 FR 21: the progress of a goal task on a reminder or late alert (amounts as numbers, the unit name of the locale is
  // composed when the text is).
  goal?: { goal: number; total: number; unit: string; unitLabel?: string };
  routineName?: string;
  taskId?: string;
  timed?: number;
  timeOfDay?: string;
  whose?: RoutineWhose;
  // Spec 183: the numbers of a routine report notice (`mine` is the viewer's own-turn rate, null without a closed own turn).
  done?: number;
  mine?: null | number;
  missed?: number;
  periodEnd?: string;
  periodStart?: string;
  reportKind?: 'MONTH' | 'WEEK';
  reportRate?: null | number;
}
export type RoutineWhose = 'ANY_MEMBER' | 'MINE' | 'PERSONAL' | 'SEVERAL';

// What a collector hands to the service (FR 30): the service knows nothing about stock or finance.
export interface NotificationItem extends NotificationItemInput {
  dedupeKey: string;
  position: number;
}
export interface NotificationItemInput {
  dueDate: string;
  module: NotificationModule;
  owner: OwnerType;
  ownerId: string;
  route: string;
  snapshot: NotificationSnapshot;
  sourceId: string;
  state: NotificationItemState;
  type: NotificationType;
  // Spec 180: reminders with the same key become ONE notice (one item per occurrence); never stored.
  groupKey?: string;
  // Spec 157: when set, only these users receive the item (a travel item is about travelers, not owners).
  userIds?: string[];
}

// FR 5: `<type>:<sourceId>:<dueDate>`; a changed date makes a new key.
export function dedupeKeyOf(
  item: Pick<NotificationItemInput, 'dueDate' | 'sourceId' | 'type'>,
): string {
  return `${item.type}:${item.sourceId}:${item.dueDate}`;
}
