import { TripIdeaBlockerKind } from '@travel/domain/enum';

export interface TripIdeaBlocker {
  count: number;
  kind: TripIdeaBlockerKind;
}
export interface TripIdeaBlockersResult {
  blockers: TripIdeaBlocker[];
  total: number;
}

// Spec 164 FR 18: only the kinds with a count above zero, in the stable order of the enum.
export const IDEA_BLOCKER_ORDER: TripIdeaBlockerKind[] = [
  TripIdeaBlockerKind.EXPENSES,
  TripIdeaBlockerKind.BOOKINGS,
  TripIdeaBlockerKind.ITINERARY,
  TripIdeaBlockerKind.CHECKLIST,
  TripIdeaBlockerKind.PACKING,
  TripIdeaBlockerKind.BUDGET,
  TripIdeaBlockerKind.SAVINGS_GOAL,
  TripIdeaBlockerKind.WALLETS,
  TripIdeaBlockerKind.CURRENCY_PLAN,
  TripIdeaBlockerKind.SPLIT,
  TripIdeaBlockerKind.SETTLEMENTS,
];

export function buildIdeaBlockers(
  counts: Partial<Record<TripIdeaBlockerKind, number>>,
): TripIdeaBlockersResult {
  const blockers = IDEA_BLOCKER_ORDER.flatMap((kind) => {
    const count = counts[kind] ?? 0;

    return count > 0 ? [{ count, kind }] : [];
  });

  return { blockers, total: blockers.reduce((sum, item) => sum + item.count, 0) };
}
