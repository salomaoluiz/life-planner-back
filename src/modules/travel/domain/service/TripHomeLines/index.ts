// Spec 154 FR 7: the pending lines of the BEFORE card, in order, each only when it has something to show. `kind` is an
// open enum on the wire: a later spec adds its kind here (and one i18n row in the client).
export enum TripHomeLineKind {
  BOOKINGS = 'BOOKINGS',
  BUDGET = 'BUDGET',
  CHECKLIST = 'CHECKLIST',
  CLOSING = 'CLOSING',
  CURRENCY = 'CURRENCY',
  ITINERARY = 'ITINERARY',
  PLACES = 'PLACES',
  SAVINGS = 'SAVINGS',
  WEATHER = 'WEATHER',
}

export type TripHomeLine =
  | {
      cities: number;
      destinationId: string;
      kind: TripHomeLineKind.WEATHER;
      max: number;
      min: number;
      rainDays: number;
    }
  | { count: number; kind: TripHomeLineKind.PLACES; mustCount: number }
  | { currency: string; kind: TripHomeLineKind.CURRENCY; left: number; todayRate: string }
  | {
      done: number;
      kind: TripHomeLineKind.CHECKLIST;
      late: number;
      nextDue: null | string;
      total: number;
    }
  | { kind: TripHomeLineKind.BOOKINGS; leftToPay: number; toBook: number }
  | { kind: TripHomeLineKind.BUDGET; total: null }
  | { kind: TripHomeLineKind.BUDGET; total: number; usedBp: number }
  | { kind: TripHomeLineKind.CHECKLIST; total: 0 }
  | { kind: TripHomeLineKind.ITINERARY; plannedDays: number; totalDays: number }
  | {
      kind: TripHomeLineKind.SAVINGS;
      percentBp: number;
      perMonth: number;
      state: 'BEHIND' | 'ON_TRACK';
    };
// Spec 158 FR 24: the stored forecast over the trip days of the next 16 days (`cities` > 1: several cities folded).
export interface HomeWeather {
  cities: number;
  destinationId: string;
  max: number;
  min: number;
  rainDays: number;
}
export interface TripHomeLinesInput {
  budget: { total: number; usedBp: number } | null;
  checklist: { done: number; late: number; nextDue: null | string; total: number };
  leftToPay: number;
  mustCount: number;
  placesCount: number;
  plannedDays: number;
  // Spec 162 FR 27: a plan with something left to buy and a rate of today.
  currency?: { currency: string; left: number; todayRate: null | string } | null;
  // Spec 161 FR 22: only for an ON_TRACK or BEHIND goal that still asks for money.
  savings?: { percentBp: number; perMonth: number; state: 'BEHIND' | 'ON_TRACK' } | null;
  toBook: number;
  totalDays: number;
  weather?: HomeWeather | null;
}

const MAX_HOME_LINES = 4;

export function buildHomeLines(input: TripHomeLinesInput): TripHomeLine[] {
  const lines: TripHomeLine[] = [];
  const { checklist } = input;

  // Spec 155 FR 21: first; no items asks to create one, every item done omits the line.
  if (checklist.total === 0) {
    lines.push({ kind: TripHomeLineKind.CHECKLIST, total: 0 });
  } else if (checklist.done < checklist.total) {
    lines.push({ kind: TripHomeLineKind.CHECKLIST, ...checklist });
  }

  // Spec 161 FR 22: right after the checklist.
  if (input.savings) {
    lines.push({ kind: TripHomeLineKind.SAVINGS, ...input.savings });
  }

  // Spec 162 FR 27: right after the savings line, before every other kind.
  if (input.currency && input.currency.left > 0 && input.currency.todayRate) {
    lines.push({
      currency: input.currency.currency,
      kind: TripHomeLineKind.CURRENCY,
      left: input.currency.left,
      todayRate: input.currency.todayRate,
    });
  }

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

  if (input.weather) {
    lines.push({ kind: TripHomeLineKind.WEATHER, ...input.weather });
  }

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

  // Spec 155 FR 22: at most four lines, the last ones (Places, then Itinerary) drop first.
  return lines.slice(0, MAX_HOME_LINES);
}
