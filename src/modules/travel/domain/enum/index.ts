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

// FR 19: CURRENT lists IN_PROGRESS then PLANNING; PAST lists DONE (and CANCELLED when asked); IDEAS lists IDEA.
export enum TripGroup {
  CURRENT = 'CURRENT',
  IDEAS = 'IDEAS',
  PAST = 'PAST',
}

// Spec 164: an idea's estimated cost is the trip total or per person.
export enum TripEstimateMode {
  PER_PERSON = 'PER_PERSON',
  TOTAL = 'TOTAL',
}

// Spec 164 FR 18: what blocks a trip from going back to an idea.
export enum TripIdeaBlockerKind {
  BOOKINGS = 'BOOKINGS',
  BUDGET = 'BUDGET',
  CHECKLIST = 'CHECKLIST',
  CURRENCY_PLAN = 'CURRENCY_PLAN',
  EXPENSES = 'EXPENSES',
  ITINERARY = 'ITINERARY',
  PACKING = 'PACKING',
  SAVINGS_GOAL = 'SAVINGS_GOAL',
  SETTLEMENTS = 'SETTLEMENTS',
  SPLIT = 'SPLIT',
  WALLETS = 'WALLETS',
}
export const IDEA_WHEN_MIN_YEAR = 2000;
export const IDEA_WHEN_MAX_YEAR = 2100;
export const IDEA_DURATION_MIN = 1;
export const IDEA_DURATION_MAX = 366;
export const IDEA_ESTIMATE_MAX = 10_000_000_000;
export const IDEA_NOTES_MAX = 1000;
export const IDEA_WHEN_MONTHLESS_OFFSET = 13;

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

// Spec 158: weather of a trip.
export enum TripDestinationGeoStatus {
  AMBIGUOUS = 'AMBIGUOUS',
  MANUAL = 'MANUAL',
  NOT_FOUND = 'NOT_FOUND',
  PENDING = 'PENDING',
  RESOLVED = 'RESOLVED',
}
export enum WeatherCityMode {
  DESTINATION = 'DESTINATION',
  ITINERARY = 'ITINERARY',
  SINGLE = 'SINGLE',
}
export enum WeatherCondition {
  CLEAR = 'CLEAR',
  CLOUDY = 'CLOUDY',
  DRIZZLE = 'DRIZZLE',
  FOG = 'FOG',
  HEAVY_RAIN = 'HEAVY_RAIN',
  PARTLY_CLOUDY = 'PARTLY_CLOUDY',
  RAIN = 'RAIN',
  SNOW = 'SNOW',
  THUNDERSTORM = 'THUNDERSTORM',
}
export enum WeatherDayKind {
  FORECAST = 'FORECAST',
  NONE = 'NONE',
  TYPICAL = 'TYPICAL',
}
export enum WeatherNoneReason {
  NO_CITY = 'NO_CITY',
  UNAVAILABLE = 'UNAVAILABLE',
}
export enum WeatherPeriodKey {
  AFTERNOON = 'AFTERNOON',
  MORNING = 'MORNING',
  NIGHT = 'NIGHT',
}
export const WEATHER_FORECAST_DAYS = 16;
export const WEATHER_MAX_DAYS = 90;
export const WEATHER_FORECAST_FRESH_MS = 3 * 60 * 60 * 1000;
export const WEATHER_FORECAST_USABLE_MS = 48 * 60 * 60 * 1000;
export const WEATHER_STORED_FORECAST_MS = 24 * 60 * 60 * 1000;
export const WEATHER_MAX_FETCHES_PER_REQUEST = 3;
export const WEATHER_NORMALS_YEARS = 10;
export const WEATHER_GEOCODE_RETRY_MS = 30 * 24 * 60 * 60 * 1000;
// Spec 159: split of a trip's expenses.
export enum TripShareDefaultRule {
  EQUAL_ALL = 'EQUAL_ALL',
  NONE = 'NONE',
}
export enum TripShareMode {
  AMOUNTS = 'AMOUNTS',
  EQUAL = 'EQUAL',
  WEIGHTS = 'WEIGHTS',
}
export enum TripShareState {
  OURS = 'OURS',
  SHARED = 'SHARED',
}
export enum TripShareTargetKind {
  GUEST_EXPENSE = 'GUEST_EXPENSE',
  INSTALLMENT_PLAN = 'INSTALLMENT_PLAN',
  RECURRENCE = 'RECURRENCE',
  SPLIT = 'SPLIT',
  TRANSACTION = 'TRANSACTION',
}
export const HOUSEHOLD_KEY = 'HOUSEHOLD';
export const MAX_SPLIT_GROUPS = 20;
export const MAX_GUEST_EXPENSES = 500;
export const MAX_BULK_TARGETS = 200;
export const SPLIT_ITEMS_PAGE = 50;

// Spec 160.
export enum TripSettlementFinanceMode {
  CREATE = 'CREATE',
  LINK = 'LINK',
  NONE = 'NONE',
}
export enum TripSettlementKind {
  PAYMENT = 'PAYMENT',
  WAIVED = 'WAIVED',
}
export const MAX_SETTLEMENTS = 500;
export const SETTLEMENTS_PAGE = 50;

// Spec 161: which kind of money a savings goal source is, and the state of a goal (computed on read, never stored).
export enum TripSavingsGoalState {
  BEHIND = 'BEHIND',
  DONE = 'DONE',
  FINISHED = 'FINISHED',
  ON_TRACK = 'ON_TRACK',
  PLAN_ONLY = 'PLAN_ONLY',
}
export enum TripSavingsSourceKind {
  ACCOUNT = 'ACCOUNT',
  ASSET = 'ASSET',
}
export enum TripSavingsTransferReason {
  DESTINATION_NOT_SOURCE = 'DESTINATION_NOT_SOURCE',
  ENDED = 'ENDED',
  NOT_TRANSFER = 'NOT_TRANSFER',
}
export const MAX_SAVINGS_SOURCES = 10;
// Spec 162 FR 2: wallets of one trip.
export const MAX_TRIP_WALLETS = 10;
