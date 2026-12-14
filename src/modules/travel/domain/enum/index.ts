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

// Spec 146 FR 1, 2, 11: the budget limits and the progress states (the same names as the app).
export enum BudgetCategoryRefusal {
  ARCHIVED = 'ARCHIVED',
  NOT_EXPENSE = 'NOT_EXPENSE',
  NOT_READABLE = 'NOT_READABLE',
  SYSTEM = 'SYSTEM',
}
export enum TripBudgetState {
  NONE = 'NONE',
  OK = 'OK',
  OVER = 'OVER',
  WARNING = 'WARNING',
}
// Spec 147: the day panel. Same names as the app.
export enum TripDayReason {
  AFTER_END = 'AFTER_END',
  BEFORE_START = 'BEFORE_START',
  NOT_IN_PROGRESS = 'NOT_IN_PROGRESS',
}
export enum TripDayState {
  EXHAUSTED = 'EXHAUSTED',
  NO_DAILY = 'NO_DAILY',
  OK = 'OK',
  OVER = 'OVER',
  WARNING = 'WARNING',
}
export const MAX_BUDGET_LINES = 30;
export const MAX_BUDGET_AMOUNT = 99_999_999_999;
export const BUDGET_SUGGESTIONS_LIMIT = 8;

// Spec 148 FR 12: where a row's date falls relative to the trip dates.
export enum TripPhase {
  AFTER = 'AFTER',
  BEFORE = 'BEFORE',
  DURING = 'DURING',
}

// Spec 149: places of a trip.
export enum TripPlacePriority {
  MAYBE = 'MAYBE',
  MUST = 'MUST',
  WANT = 'WANT',
}
export const MAX_PLACES_PER_TRIP = 300;
export const MAX_PLACE_CATEGORIES = 100;
export const VISITED_PLACES_PAGE_SIZE = 50;
export const PLACE_SUMMARY_LIMIT = 5;

// Spec 150: itinerary of a trip; spec 151 adds BOOKING.
export enum TripItineraryItemKind {
  BOOKING = 'BOOKING',
  NOTE = 'NOTE',
  PLACE = 'PLACE',
}
export const MAX_ITEMS_PER_DAY = 40;
export const MAX_ITEMS_PER_TRIP = 600;
export const ITINERARY_DAY_TITLE_MAX = 60;
export const ITINERARY_NOTE_TITLE_MAX = 80;
export const ITINERARY_NOTES_MAX = 500;

// Spec 151: bookings of a trip.
export enum TripBookingEvent {
  END = 'END',
  START = 'START',
}
export enum TripBookingKind {
  ACTIVITY = 'ACTIVITY',
  CAR_RENTAL = 'CAR_RENTAL',
  FLIGHT = 'FLIGHT',
  INSURANCE = 'INSURANCE',
  LODGING = 'LODGING',
  OTHER = 'OTHER',
  TRANSPORT = 'TRANSPORT',
}
export enum TripBookingStatus {
  CANCELLED = 'CANCELLED',
  CONFIRMED = 'CONFIRMED',
  TO_BOOK = 'TO_BOOK',
}
// FR 17: what an event is called in the itinerary (the app translates these).
export enum TripBookingEventLabel {
  ARRIVAL = 'ARRIVAL',
  CHECK_IN = 'CHECK_IN',
  CHECK_OUT = 'CHECK_OUT',
  DEPARTURE = 'DEPARTURE',
  END = 'END',
  PICK_UP = 'PICK_UP',
  RETURN = 'RETURN',
  START = 'START',
}
export enum TripBookingPaymentState {
  PAID = 'PAID',
  SCHEDULED = 'SCHEDULED',
}
export const MAX_BOOKINGS_PER_TRIP = 200;
export const MAX_BOOKING_LINKS = 20;
export const BOOKING_NEXT_PREVIEW = 3;

// Spec 155: preparation checklist of a trip.
export enum TripChecklistGroup {
  CONNECTIVITY = 'CONNECTIVITY',
  DOCUMENTS = 'DOCUMENTS',
  HEALTH = 'HEALTH',
  HOME = 'HOME',
  MONEY = 'MONEY',
  OTHER = 'OTHER',
  TRANSPORT = 'TRANSPORT',
}
// FR 6: the state of an item against the client's `today`.
export enum ChecklistState {
  DONE = 'DONE',
  DUE_SOON = 'DUE_SOON',
  LATE = 'LATE',
  NO_DEADLINE = 'NO_DEADLINE',
  ON_TIME = 'ON_TIME',
}
export const MAX_CHECKLIST_ITEMS = 200;
export const MAX_CHECKLIST_TEMPLATES = 50;
export const MAX_CHECKLIST_TEMPLATE_ITEMS = 100;
export const CHECKLIST_PREVIEW_LIMIT = 5;
export const CHECKLIST_DUE_SOON_DAYS = 7;

// Spec 156: packing list of a trip.
export enum PackingQuantityMode {
  FIXED = 'FIXED',
  NONE = 'NONE',
  PER_DAY = 'PER_DAY',
}
export const MAX_PACKING_ITEMS = 300;
export const MAX_PACKING_TEMPLATES = 50;
export const MAX_PACKING_TEMPLATE_ITEMS = 200;
