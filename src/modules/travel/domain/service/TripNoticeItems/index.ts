import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  NoticeBooking,
  NoticeChecklistItem,
  NoticeTrip,
} from '@travel/domain/entity/TripNoticeEntity';
import { TripBookingEvent } from '@travel/domain/enum';
import {
  bookingPreparation,
  checklistByRecipient,
  checklistLine,
  pendingChecklist,
} from '@travel/domain/service/TripPreparationNotices';
import { plannedReminders, summaryEvents } from '@travel/domain/service/TripReminderPlan';
import { statusNotice } from '@travel/domain/service/TripStatusNotices';

// Spec 157 FR 5-15: what one trip says to its travelers, built from the batched reads. Pure; the API turns it into
// notification items and reminders. `userIds` are the MEMBER travelers that did not mute the trip and travel on it.
export interface TripNoticeSummaryItem {
  bookingId?: string;
  bookingKind?: string;
  description: string;
  dueDate: string;
  event?: 'END' | 'START';
  eventLocal?: string;
  labels?: string[];
  labelsLate?: number[];
  more?: number;
  offsetKey?: string;
  owner: OwnerType;
  ownerId: string;
  route: string;
  sourceId: string;
  state: 'DUE_TODAY' | 'OVERDUE' | 'UPCOMING';
  tripId: string;
  tripName: string;
  type: 'TRAVEL_BOOKING' | 'TRAVEL_PREPARATION' | 'TRAVEL_STATUS';
  userIds: string[];
}
export interface TripReminderCandidate {
  bookingId: string;
  bookingKind: string;
  code: null | string;
  date: string;
  event: TripBookingEvent;
  offsetKey: string;
  offsetMinutes: number;
  owner: OwnerType;
  ownerId: string;
  place: string;
  route: string;
  time: string;
  title: string;
  tripId: string;
  tripName: string;
  userIds: string[];
}

export function bookingPath(tripId: string, bookingId: string): string {
  return `/travel/trip/${tripId}/bookings?bookingId=${bookingId}`;
}
export function reminderCandidatesOf(
  trip: NoticeTrip,
  bookings: NoticeBooking[],
): TripReminderCandidate[] {
  return bookings.flatMap((booking) => {
    const userIds = recipientsOf(booking, trip);

    return userIds.length === 0
      ? []
      : plannedReminders(booking).map((planned) => ({
          ...base(trip),
          bookingId: booking.id,
          bookingKind: booking.kind,
          code: booking.confirmationCode,
          date: planned.date,
          event: planned.event,
          offsetKey: planned.offsetKey,
          offsetMinutes: planned.offsetMinutes,
          place: placeOf(booking),
          route: bookingPath(trip.id, booking.id),
          time: planned.time,
          title: booking.title,
          userIds,
        }));
  });
}
export function summaryItemsOf(params: {
  bookings: NoticeBooking[];
  checklist: NoticeChecklistItem[];
  leftToPay: Map<string, null | number>;
  today: string;
  trip: NoticeTrip;
}): TripNoticeSummaryItem[] {
  const { bookings, checklist, leftToPay, today, trip } = params;
  const unmuted = trip.travelers.filter((traveler) => !traveler.muted);
  const items: TripNoticeSummaryItem[] = [];

  if (unmuted.length === 0) {
    return items;
  }

  const status = statusNotice(trip, today);

  if (status) {
    items.push({
      ...base(trip),
      description: trip.name,
      dueDate: today,
      event: status,
      route: status === 'END' ? closingPath(trip.id) : tripPath(trip.id),
      sourceId: `${trip.id}:${status}`,
      state: 'DUE_TODAY',
      type: 'TRAVEL_STATUS',
      userIds: unmuted.map((traveler) => traveler.userId),
    });
  }

  for (const booking of bookings) {
    const userIds = recipientsOf(booking, trip);

    if (userIds.length === 0) {
      continue;
    }

    for (const event of summaryEvents(booking, today)) {
      items.push({
        ...base(trip),
        bookingId: booking.id,
        bookingKind: booking.kind,
        description: booking.title,
        dueDate: event.date,
        event: event.event,
        eventLocal: event.time ? `${event.date}T${event.time}` : event.date,
        labels: [booking.title],
        offsetKey: 'LINE',
        route: bookingPath(trip.id, booking.id),
        sourceId: `${booking.id}:${event.event}:LINE`,
        state: event.date === today ? 'DUE_TODAY' : 'UPCOMING',
        type: 'TRAVEL_BOOKING',
        userIds,
      });
    }

    const prep = bookingPreparation(booking, leftToPay.get(booking.id) ?? null, today);

    if (prep) {
      items.push({
        ...base(trip),
        bookingId: booking.id,
        bookingKind: booking.kind,
        description: booking.title,
        dueDate: booking.startDate,
        labels: [booking.title],
        offsetKey: prep.kind,
        route: bookingPath(trip.id, booking.id),
        sourceId: `${booking.id}:${prep.kind}`,
        state: prep.state,
        type: 'TRAVEL_PREPARATION',
        userIds,
      });
    }
  }

  const memberUserByTraveler = new Map(trip.travelers.map((t) => [t.id, t.userId]));
  const byUser = checklistByRecipient(
    pendingChecklist(checklist, trip.startDate, today),
    memberUserByTraveler,
    unmuted.map((traveler) => traveler.userId),
  );

  for (const [userId, pending] of byUser) {
    if (unmuted.every((traveler) => traveler.userId !== userId)) {
      continue;
    }

    const line = checklistLine(pending, today);

    items.push({
      ...base(trip),
      description: trip.name,
      dueDate: today,
      labels: line.titles,
      labelsLate: line.late,
      more: line.more,
      offsetKey: 'CHECKLIST',
      route: `${tripPath(trip.id)}/checklist`,
      sourceId: `${trip.id}:CHECKLIST`,
      state: line.state,
      type: 'TRAVEL_PREPARATION',
      userIds: [userId],
    });
  }

  return items;
}
// Spec 163 FR 2: the closing screen of a trip ("ended yesterday: Complete" and the invoice notices open it).
export function closingPath(tripId: string): string {
  return `${tripPath(tripId)}/closing`;
}
export function tripPath(tripId: string): string {
  return `/travel/trip/${tripId}`;
}

function base(trip: NoticeTrip) {
  return { owner: trip.owner, ownerId: trip.ownerId, tripId: trip.id, tripName: trip.name };
}
function placeOf(booking: NoticeBooking): string {
  return [booking.fromPlace, booking.toPlace].filter(Boolean).join(' → ');
}
function recipientsOf(booking: NoticeBooking, trip: NoticeTrip): string[] {
  return trip.travelers
    .filter((traveler) => !traveler.muted)
    .filter((traveler) => booking.allTravelers || booking.travelerIds.includes(traveler.id))
    .map((traveler) => traveler.userId);
}
