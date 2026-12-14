import { TripBookingStatus } from '@travel/domain/enum';
import { addDays, computeDue } from '@travel/domain/service/TripChecklistDue';

// Spec 157 FR 13-14. Dates are ISO days.
export const TO_BOOK_WINDOW_DAYS = 14;
export const LEFT_TO_PAY_WINDOW_DAYS = 7;
export const CHECKLIST_TITLES_SHOWN = 3;

export interface ChecklistInput {
  daysBefore: null | number;
  doneAt: Date | null;
  id: string;
  title: string;
  travelerId: null | string;
}
export interface ChecklistLine {
  late: number[];
  more: number;
  state: 'DUE_TODAY' | 'OVERDUE';
  titles: string[];
}

// FR 13: not done, due today or late, from the first day it qualifies until the trip start date included.
export function pendingChecklist(
  items: ChecklistInput[],
  startDate: string,
  today: string,
): ({ dueDate: string } & ChecklistInput)[] {
  if (today > startDate) {
    return [];
  }

  return items.flatMap((item) => {
    const { dueDate } = computeDue({
      daysBefore: item.daysBefore,
      doneAt: item.doneAt,
      startDate,
      today,
    });

    return item.doneAt === null && dueDate !== null && dueDate <= today
      ? [{ ...item, dueDate }]
      : [];
  });
}

// FR 13: the responsible MEMBER gets its own items; no responsible, or a GUEST one, goes to every member.
export function checklistByRecipient(
  items: ({ dueDate: string } & ChecklistInput)[],
  memberUserByTraveler: Map<string, string>,
  allMemberUserIds: string[],
): Map<string, ({ dueDate: string } & ChecklistInput)[]> {
  const result = new Map<string, ({ dueDate: string } & ChecklistInput)[]>();

  for (const item of items) {
    const owner = item.travelerId ? memberUserByTraveler.get(item.travelerId) : undefined;

    for (const userId of owner ? [owner] : allMemberUserIds) {
      result.set(userId, [...(result.get(userId) ?? []), item]);
    }
  }

  return result;
}
export function checklistLine(
  items: ({ dueDate: string } & ChecklistInput)[],
  today: string,
): ChecklistLine {
  const sorted = [...items].sort(
    (a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title),
  );
  const shown = sorted.slice(0, CHECKLIST_TITLES_SHOWN);

  return {
    late: shown.flatMap((item, index) => (item.dueDate < today ? [index] : [])),
    more: sorted.length - shown.length,
    state: sorted.some((item) => item.dueDate === today) ? 'DUE_TODAY' : 'OVERDUE',
    titles: shown.map((item) => item.title),
  };
}

// FR 14: a TO_BOOK booking starting within 14 days, a CONFIRMED one with something left to pay within 7 days.
export function bookingPreparation(
  booking: { payAtProperty: boolean; startDate: string; status: TripBookingStatus },
  leftToPay: null | number,
  today: string,
): { kind: 'LEFT_TO_PAY' | 'TO_BOOK'; state: 'DUE_TODAY' | 'UPCOMING' } | null {
  const state = booking.startDate === today ? 'DUE_TODAY' : 'UPCOMING';

  if (booking.startDate < today) {
    return null;
  }
  if (
    booking.status === TripBookingStatus.TO_BOOK &&
    booking.startDate <= addDays(today, TO_BOOK_WINDOW_DAYS)
  ) {
    return { kind: 'TO_BOOK', state };
  }
  if (
    booking.status === TripBookingStatus.CONFIRMED &&
    !booking.payAtProperty &&
    (leftToPay ?? 0) > 0 &&
    booking.startDate <= addDays(today, LEFT_TO_PAY_WINDOW_DAYS)
  ) {
    return { kind: 'LEFT_TO_PAY', state };
  }

  return null;
}
