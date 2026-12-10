// Spec 154 FR 7: the pending lines of the BEFORE card, in order, each only when it has something to show. `kind` is an
// open enum on the wire: a later spec adds its kind here (and one i18n row in the client).
export enum TripHomeLineKind {
  BOOKINGS = 'BOOKINGS',
  BUDGET = 'BUDGET',
  ITINERARY = 'ITINERARY',
  PLACES = 'PLACES',
}

export type TripHomeLine =
  | { count: number; kind: TripHomeLineKind.PLACES; mustCount: number }
  | { kind: TripHomeLineKind.BOOKINGS; leftToPay: number; toBook: number }
  | { kind: TripHomeLineKind.BUDGET; total: null }
  | { kind: TripHomeLineKind.BUDGET; total: number; usedBp: number }
  | { kind: TripHomeLineKind.ITINERARY; plannedDays: number; totalDays: number };
export interface TripHomeLinesInput {
  budget: { total: number; usedBp: number } | null;
  leftToPay: number;
  mustCount: number;
  placesCount: number;
  plannedDays: number;
  toBook: number;
  totalDays: number;
}

export function buildHomeLines(input: TripHomeLinesInput): TripHomeLine[] {
  const lines: TripHomeLine[] = [];

  if (input.toBook > 0 || input.leftToPay > 0) {
    lines.push({
      kind: TripHomeLineKind.BOOKINGS,
      leftToPay: input.leftToPay,
      toBook: input.toBook,
    });
  }

  lines.push(
    input.budget
      ? { kind: TripHomeLineKind.BUDGET, total: input.budget.total, usedBp: input.budget.usedBp }
      : { kind: TripHomeLineKind.BUDGET, total: null },
  );

  if (input.plannedDays < input.totalDays) {
    lines.push({
      kind: TripHomeLineKind.ITINERARY,
      plannedDays: input.plannedDays,
      totalDays: input.totalDays,
    });
  }
  if (input.placesCount > 0) {
    lines.push({
      count: input.placesCount,
      kind: TripHomeLineKind.PLACES,
      mustCount: input.mustCount,
    });
  }

  return lines;
}
