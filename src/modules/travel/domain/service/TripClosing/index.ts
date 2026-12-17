import { TripStatus } from '@travel/domain/enum';

// Spec 163 FR 1, 16, 19, 20, 27: the pure rules of the trip closing. Texts are built by the clients from the tokens.
export const PENDING_KINDS = [
  'ESTIMATES',
  'BOOKINGS',
  'SETTLEMENTS',
  'LEFTOVER',
  'UNPAID',
] as const;
export interface PendingInput {
  bookingsLeftToPay: number;
  // Estimated rows the user can write plus the ones only another member can confirm.
  estimates: number;
  leftovers: number;
  settlementsPending: boolean;
  unpaid: number;
}
export interface PendingItem {
  count: number;
  kind: PendingKind;
}
export type PendingKind = (typeof PENDING_KINDS)[number];

const CLOSABLE: TripStatus[] = [TripStatus.PLANNING, TripStatus.IN_PROGRESS, TripStatus.DONE];

// FR 1: from the last day of the trip, or any DONE trip; never CANCELLED or IDEA.
export function isClosingAvailable(input: {
  endDate?: string;
  status: TripStatus;
  today: string;
}): boolean {
  if (!CLOSABLE.includes(input.status) || input.endDate === undefined) {
    return false;
  }

  return input.status === TripStatus.DONE || input.today >= input.endDate;
}
// FR 16: the five kinds in the order of the screen, each with its count, hidden when zero.
export function pendingItems(input: PendingInput): PendingItem[] {
  const counts: Record<PendingKind, number> = {
    BOOKINGS: input.bookingsLeftToPay,
    ESTIMATES: input.estimates,
    LEFTOVER: input.leftovers,
    SETTLEMENTS: input.settlementsPending ? 1 : 0,
    UNPAID: input.unpaid,
  };

  return PENDING_KINDS.filter((kind) => counts[kind] > 0).map((kind) => ({
    count: counts[kind],
    kind,
  }));
}
// FR 19: the tokens of the confirmation sentence (the client writes the text in its language).
export function pendingSentence(items: PendingItem[]): { count: number; kinds: PendingItem[] } {
  return { count: items.length, kinds: items };
}
// FR 20: "Closed on" needs a DONE trip and an empty pending list.
export function shouldBeClosed(input: { pendingTotal: number; status: TripStatus }): boolean {
  return input.status === TripStatus.DONE && input.pendingTotal === 0;
}
