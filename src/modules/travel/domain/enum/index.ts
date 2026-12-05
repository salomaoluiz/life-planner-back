// Spec 143 FR 4. IDEA is reserved for a later spec (a trip without dates): create and update refuse it.
export enum TripStatus {
  CANCELLED = 'CANCELLED',
  DONE = 'DONE',
  IDEA = 'IDEA',
  IN_PROGRESS = 'IN_PROGRESS',
  PLANNING = 'PLANNING',
}
export enum TripTravelerKind {
  GUEST = 'GUEST',
  MEMBER = 'MEMBER',
}

// FR 19: CURRENT lists IN_PROGRESS then PLANNING; PAST lists DONE (and CANCELLED when asked).
export enum TripGroup {
  CURRENT = 'CURRENT',
  PAST = 'PAST',
}

// FR 12: the destination currencies. Mirrors the finance list without BRL (BRL is "no destination currency"); the
// test pins it against finance so a new finance currency is a conscious change here.
export const TRIP_CURRENCIES = [
  'USD',
  'EUR',
  'GBP',
  'ARS',
  'CLP',
  'UYU',
  'MXN',
  'CAD',
  'CHF',
  'JPY',
] as const;

export const MAX_DESTINATIONS = 20;
export const MAX_TRAVELERS = 50;
export const MAX_TRIP_DAYS = 366;
export const TRIPS_PAGE_SIZE = 30;
export const GUEST_SUGGESTIONS_LIMIT = 10;
export const DEFAULT_TRIP_COLOR = '#4F5BD5';
export const DEFAULT_TRIP_ICON = 'airplane';
