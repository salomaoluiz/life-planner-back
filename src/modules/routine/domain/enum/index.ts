// Spec 173: the 114 recurrence units (own copy: modules do not import each other).
export enum OccurrenceStateValue {
  DONE = 'DONE',
  MISSED = 'MISSED',
  OVERDUE = 'OVERDUE',
  PENDING = 'PENDING',
  SKIPPED = 'SKIPPED',
}
export enum RecurrenceUnit {
  DAY = 'DAY',
  MONTH = 'MONTH',
  WEEK = 'WEEK',
  YEAR = 'YEAR',
}
export enum RoutineAssignmentMode {
  ASSIGNEES = 'ASSIGNEES',
  ROTATION = 'ROTATION',
}
export enum RoutineDayPeriod {
  AFTERNOON = 'AFTERNOON',
  EVENING = 'EVENING',
  MORNING = 'MORNING',
}
// The 422 codes of the routines API (spec 173 section 7, spec 174 section 7).
export enum RoutineErrorCode {
  ASSIGNEE_DUPLICATED = 'ASSIGNEE_DUPLICATED',
  ASSIGNEE_NOT_ALLOWED = 'ASSIGNEE_NOT_ALLOWED',
  ASSIGNEE_NOT_MEMBER = 'ASSIGNEE_NOT_MEMBER',
  COMMENT_INVALID = 'COMMENT_INVALID',
  COMMENT_LIMIT = 'COMMENT_LIMIT',
  COMMENT_NOT_FOUND = 'COMMENT_NOT_FOUND',
  CONSUMPTION_ITEM_NOT_LINKED = 'CONSUMPTION_ITEM_NOT_LINKED',
  DATE_OUT_OF_RANGE = 'DATE_OUT_OF_RANGE',
  DONE_ON_INVALID = 'DONE_ON_INVALID',
  FREQUENCY_INVALID = 'FREQUENCY_INVALID',
  GOAL_DATE_NOT_ALLOWED = 'GOAL_DATE_NOT_ALLOWED',
  GOAL_ENTRY_LIMIT = 'GOAL_ENTRY_LIMIT',
  GOAL_ENTRY_NOT_FOUND = 'GOAL_ENTRY_NOT_FOUND',
  GOAL_FREQUENCY_NOT_ALLOWED = 'GOAL_FREQUENCY_NOT_ALLOWED',
  GOAL_INVALID = 'GOAL_INVALID',
  GOAL_NOT_SET = 'GOAL_NOT_SET',
  GOAL_PERSONAL_ONLY = 'GOAL_PERSONAL_ONLY',
  GOAL_TASK_USE_ENTRIES = 'GOAL_TASK_USE_ENTRIES',
  ICON_NOT_FOUND = 'ICON_NOT_FOUND',
  LAST_DONE_INVALID = 'LAST_DONE_INVALID',
  MARK_DATE_NOT_DUE = 'MARK_DATE_NOT_DUE',
  MARK_DATE_OUT_OF_RANGE = 'MARK_DATE_OUT_OF_RANGE',
  MARK_DONE_BY_INVALID = 'MARK_DONE_BY_INVALID',
  MARK_NOT_ALLOWED = 'MARK_NOT_ALLOWED',
  MARK_NOT_LATEST = 'MARK_NOT_LATEST',
  MENTION_NOT_ALLOWED = 'MENTION_NOT_ALLOWED',
  MESSAGE_TOO_LONG = 'MESSAGE_TOO_LONG',
  MONTH_OUT_OF_RANGE = 'MONTH_OUT_OF_RANGE',
  NOT_ALLOWED_OWN_REQUEST = 'NOT_ALLOWED_OWN_REQUEST',
  NOT_COMMENT_AUTHOR = 'NOT_COMMENT_AUTHOR',
  NOT_ENOUGH_POINTS = 'NOT_ENOUGH_POINTS',
  NOTE_NOT_ALLOWED = 'NOTE_NOT_ALLOWED',
  NOTE_TOO_LONG = 'NOTE_TOO_LONG',
  OCCURRENCE_NOT_FOUND = 'OCCURRENCE_NOT_FOUND',
  OCCURRENCE_SKIPPED = 'OCCURRENCE_SKIPPED',
  OWNER_NOT_MEMBER = 'OWNER_NOT_MEMBER',
  PERIOD_OUT_OF_RANGE = 'PERIOD_OUT_OF_RANGE',
  PERIOD_START_INVALID = 'PERIOD_START_INVALID',
  POINTS_DISABLED = 'POINTS_DISABLED',
  REDEMPTION_NOT_OPEN = 'REDEMPTION_NOT_OPEN',
  REWARD_ARCHIVED = 'REWARD_ARCHIVED',
  REWARD_LIMIT = 'REWARD_LIMIT',
  REWARD_NAME_TAKEN = 'REWARD_NAME_TAKEN',
  ROOM_LIMIT = 'ROOM_LIMIT',
  ROOM_NAME_TAKEN = 'ROOM_NAME_TAKEN',
  ROOM_NOT_IN_OWNER = 'ROOM_NOT_IN_OWNER',
  ROOM_ORDER_INVALID = 'ROOM_ORDER_INVALID',
  ROTATION_MEMBER_DUPLICATED = 'ROTATION_MEMBER_DUPLICATED',
  ROTATION_MEMBER_NOT_MEMBER = 'ROTATION_MEMBER_NOT_MEMBER',
  ROTATION_MEMBERS_COUNT = 'ROTATION_MEMBERS_COUNT',
  ROTATION_NOT_ALLOWED = 'ROTATION_NOT_ALLOWED',
  ROTATION_START_INVALID = 'ROTATION_START_INVALID',
  ROTATION_UNIT_INVALID = 'ROTATION_UNIT_INVALID',
  ROTATION_UNIT_NOT_ALLOWED = 'ROTATION_UNIT_NOT_ALLOWED',
  ROTATION_WITH_ASSIGNEES = 'ROTATION_WITH_ASSIGNEES',
  ROUTINE_ARCHIVED = 'ROUTINE_ARCHIVED',
  ROUTINE_LIMIT = 'ROUTINE_LIMIT',
  ROUTINE_NAME_TAKEN = 'ROUTINE_NAME_TAKEN',
  ROUTINE_OWNER_CHANGE_NOT_ALLOWED = 'ROUTINE_OWNER_CHANGE_NOT_ALLOWED',
  ROUTINE_TEMPLATE_EMPTY = 'ROUTINE_TEMPLATE_EMPTY',
  ROUTINE_TEMPLATE_LIMIT = 'ROUTINE_TEMPLATE_LIMIT',
  ROUTINE_TEMPLATE_NAME_TAKEN = 'ROUTINE_TEMPLATE_NAME_TAKEN',
  ROUTINE_TEMPLATE_NOTHING_TO_ADD = 'ROUTINE_TEMPLATE_NOTHING_TO_ADD',
  SCHEDULE_MODE_NOT_ALLOWED = 'SCHEDULE_MODE_NOT_ALLOWED',
  SKIP_REASON_TOO_LONG = 'SKIP_REASON_TOO_LONG',
  STOCK_ITEM_NOT_FOUND = 'STOCK_ITEM_NOT_FOUND',
  STOCK_ITEM_NOT_IN_OWNER = 'STOCK_ITEM_NOT_IN_OWNER',
  STOCK_LINK_DUPLICATE = 'STOCK_LINK_DUPLICATE',
  STOCK_LINK_LIMIT = 'STOCK_LINK_LIMIT',
  STOCK_QUANTITY_INVALID = 'STOCK_QUANTITY_INVALID',
  SWAP_COUNTERPART_INVALID = 'SWAP_COUNTERPART_INVALID',
  SWAP_NOT_ALLOWED = 'SWAP_NOT_ALLOWED',
  SWAP_REQUEST_NOT_OPEN = 'SWAP_REQUEST_NOT_OPEN',
  SWAP_REQUEST_STALE = 'SWAP_REQUEST_STALE',
  SWAP_TARGET_INVALID = 'SWAP_TARGET_INVALID',
  SWAP_TARGET_REQUIRED = 'SWAP_TARGET_REQUIRED',
  TASK_ARCHIVED = 'TASK_ARCHIVED',
  TASK_ASSIGNEES_CHANGED = 'TASK_ASSIGNEES_CHANGED',
  TASK_DATES_INVALID = 'TASK_DATES_INVALID',
  TASK_LIMIT = 'TASK_LIMIT',
  TASK_NAME_TAKEN = 'TASK_NAME_TAKEN',
  TASK_NOT_IN_ROUTINE = 'TASK_NOT_IN_ROUTINE',
  TIME_INVALID = 'TIME_INVALID',
  WEEK_NOT_MONDAY = 'WEEK_NOT_MONDAY',
  WEEK_OUT_OF_RANGE = 'WEEK_OUT_OF_RANGE',
  WEEK_TARGET_REACHED = 'WEEK_TARGET_REACHED',
  WEIGHT_INVALID = 'WEIGHT_INVALID',
  WEIGHT_NOT_ALLOWED = 'WEIGHT_NOT_ALLOWED',
}
export enum RoutineFrequencyKind {
  INTERVAL = 'INTERVAL',
  ONCE = 'ONCE',
  TIMES_PER_WEEK = 'TIMES_PER_WEEK',
}
// Spec 191: the unit of a daily quantity goal (integer units: GLASSES, ML, PAGES, STEPS, TIMES; the rest accept 2 decimals).
export enum RoutineGoalUnit {
  CUSTOM = 'CUSTOM',
  GLASSES = 'GLASSES',
  HOURS = 'HOURS',
  KM = 'KM',
  MINUTES = 'MINUTES',
  ML = 'ML',
  PAGES = 'PAGES',
  STEPS = 'STEPS',
  TIMES = 'TIMES',
}
export enum RoutineMarkStatus {
  DONE = 'DONE',
  SKIPPED = 'SKIPPED',
}
// Spec 189: the states of a reward request and why a request was closed without an answer.
export enum RoutineRedemptionResolution {
  MEMBER_LEFT = 'MEMBER_LEFT',
}
export enum RoutineRedemptionStatus {
  CANCELLED = 'CANCELLED',
  CONFIRMED = 'CONFIRMED',
  REFUSED = 'REFUSED',
  REQUESTED = 'REQUESTED',
}
export enum RoutineRotationUnit {
  MONTH = 'MONTH',
  OCCURRENCE = 'OCCURRENCE',
  WEEK = 'WEEK',
}
// Spec 185: how a task counts its due dates (CALENDAR: fixed by the calendar; FROM_LAST_DONE: last time done + interval).
export enum RoutineScheduleMode {
  CALENDAR = 'CALENDAR',
  FROM_LAST_DONE = 'FROM_LAST_DONE',
}
export enum RoutineSkipReasonKey {
  NO_TIME = 'NO_TIME',
  NOT_NEEDED = 'NOT_NEEDED',
  TRAVELING = 'TRAVELING',
}
// Spec 177: requests to take or swap one occurrence and the per-date overrides they write.
export enum RoutineSwapKind {
  PASS = 'PASS',
  SWAP = 'SWAP',
}
export enum RoutineSwapResolution {
  BY_REQUESTER = 'BY_REQUESTER',
  MARKED = 'MARKED',
  MEMBER_LEFT = 'MEMBER_LEFT',
  SUPERSEDED = 'SUPERSEDED',
  TASK_EDITED = 'TASK_EDITED',
  TIME = 'TIME',
}
export enum RoutineSwapStatus {
  ACCEPTED = 'ACCEPTED',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
  OPEN = 'OPEN',
  REFUSED = 'REFUSED',
}
// Spec 179: the reasons of a 422 MARK_NOT_ALLOWED on the skip batch.
export enum MarkNotAllowedReason {
  MARKED = 'MARKED',
  NOT_DUE = 'NOT_DUE',
  NOT_OPEN = 'NOT_OPEN',
  OUT_OF_WINDOW = 'OUT_OF_WINDOW',
}
// Spec 182: what a day of the task history offers, what it is, why an off-schedule day is off, and the periods of the numbers.
export enum HistoryAction {
  MARK_DONE = 'MARK_DONE',
  SKIP = 'SKIP',
  UNDO = 'UNDO',
}
export enum HistoryDayKind {
  DUE = 'DUE',
  OFF_SCHEDULE = 'OFF_SCHEDULE',
}
export enum HistoryOffScheduleReason {
  BEFORE_SCHEDULE_CHANGE = 'BEFORE_SCHEDULE_CHANGE',
  NOT_DUE = 'NOT_DUE',
}
export enum HistoryPeriod {
  D30 = '30D',
  D90 = '90D',
  M12 = '12M',
}
// Spec 179: which rule made an occurrence missed (the next due date or the 7 days limit).
export enum MissedBy {
  DAYS_LIMIT = 'DAYS_LIMIT',
  NEXT_OCCURRENCE = 'NEXT_OCCURRENCE',
}
export enum RoutineTimeKind {
  ANY = 'ANY',
  EXACT = 'EXACT',
  PERIOD = 'PERIOD',
}
export enum RoutineTurnOverrideSource {
  DIRECT = 'DIRECT',
  REQUEST = 'REQUEST',
}
// The reasons of a 422 SWAP_NOT_ALLOWED (spec 177 FR 2).
export enum SwapNotAllowedReason {
  ALREADY_REQUESTED = 'ALREADY_REQUESTED',
  ASSIGNMENT_MODE = 'ASSIGNMENT_MODE',
  MARKED = 'MARKED',
  MISSED = 'MISSED',
  NOT_FAMILY = 'NOT_FAMILY',
  NOT_OWNER = 'NOT_OWNER',
  OUT_OF_RANGE = 'OUT_OF_RANGE',
  OVERDUE = 'OVERDUE',
  TIMES_PER_WEEK = 'TIMES_PER_WEEK',
}

export const ROUTINE_DEFAULT_COLOR = '#4F5BD5';
// The 058 catalog has no "repeat" icon; `clock-outline` ("Relogio") is the closest.
export const ROUTINE_DEFAULT_ICON = 'clock-outline';
export const ROUTINE_LIMITS = {
  assignees: 20,
  descriptionLength: 500,
  notesLength: 1000,
  routineNameLength: 60,
  routines: 200,
  taskNameLength: 80,
  tasks: 100,
} as const;
// Spec 114 limits per unit.
export const ROUTINE_INTERVAL_LIMITS: Record<RecurrenceUnit, number> = {
  [RecurrenceUnit.DAY]: 365,
  [RecurrenceUnit.MONTH]: 24,
  [RecurrenceUnit.WEEK]: 52,
  [RecurrenceUnit.YEAR]: 10,
};
export const ROUTINE_MIN_DAY = '2000-01-01';
export const ROUTINE_MAX_DAY = '2100-12-31';
export const ROUTINE_TIMES_PER_WEEK_MAX = 6;

// Spec 174: marks may be written from today - 7 to today + 7 (a ONCE occurrence may be older).
export const ROUTINE_MARK_WINDOW_DAYS = 7;
// Namespace of the deterministic mark id (uuid v5 of `taskId:dueDate`); a fixed random uuid, not a secret.
export const ROUTINE_MARK_NAMESPACE = '6f1d3a52-8c0e-4b7a-9d21-5e4c7a9b1f30';
// Spec 175: a rotation has 2 to 20 ordered members.
export const ROTATION_MIN_MEMBERS = 2;
export const ROTATION_MAX_MEMBERS = 20;
export const ROUTINE_SKIP_REASON_MAX = 200;
export const ROUTINE_UPCOMING_LIMIT = 20;
// Spec 179: `previous` of the day read keeps at most this many overdue occurrences (the rest is `previousTotal`).
export const ROUTINE_DAY_PREVIOUS_LIMIT = 5;
// Spec 179: an unmarked occurrence is missed 7 days after its due date at the latest.
export const MISSED_AFTER_DAYS = 7;
// Spec 179: the turn alert looks at the last 60 days and fires at 3 missed turns in a row.
export const MISSED_STREAK_LOOKBACK_DAYS = 60;
export const MISSED_STREAK_THRESHOLD = 3;
// Spec 182: the history looks back 12 months; the period keys are 30 days, 90 days and the whole lookback.
export const HISTORY_LOOKBACK_MONTHS = 12;
export const HISTORY_PERIOD_DAYS: Record<Exclude<HistoryPeriod, HistoryPeriod.M12>, number> = {
  [HistoryPeriod.D30]: 30,
  [HistoryPeriod.D90]: 90,
};
// Spec 179: the most dates one skip batch takes.
export const SKIP_BATCH_MAX = 14;
// Spec 179: the most due dates an alert returns (the count stays the real one).
export const ALERT_DUE_DATES_MAX = 5;
// Spec 180: routine notices. The overdue push comes this many minutes after the reminder, a grouped push names at
// most ROUTINE_NOTICE_NAMES tasks, the modal looks ROUTINE_NOTICES_DAYS_AHEAD days ahead and lists at most
// ROUTINE_NOTICES_UPCOMING_MAX reminders, the reminder window is the one of the 157 tick.
export const ROUTINE_OVERDUE_PUSH_MINUTES = 60;
export const ROUTINE_NOTICES_DAYS_AHEAD = 7;
export const ROUTINE_NOTICES_UPCOMING_MAX = 20;
export const ROUTINE_NOTICE_NAMES = 3;
export const ROUTINE_REMINDER_WINDOW_MINUTES = 60;
// Minute of the day when a period ends; evening ends with the day (never late on its own day).
export const PERIOD_END_MINUTES: Record<RoutineDayPeriod, number> = {
  [RoutineDayPeriod.AFTERNOON]: 1080,
  [RoutineDayPeriod.EVENING]: 1440,
  [RoutineDayPeriod.MORNING]: 720,
};
// Spec 176: the weight of a task (effort 1-5, default 2) and the balance window in weeks.
export const ROUTINE_TASK_WEIGHT = { DEFAULT: 2, MAX: 5, MIN: 1 } as const;
export const ROUTINE_BALANCE_WEEKS = 26;
// Spec 178: the people of the week grid (the viewer, the accepted members, who left the family but still holds marks).
export enum RoutineWeekPersonKind {
  FORMER_MEMBER = 'FORMER_MEMBER',
  MEMBER = 'MEMBER',
  VIEWER = 'VIEWER',
}
export const ROUTINE_BALANCE_SUGGESTIONS = 3;
// Spec 177: requests reach 14 days ahead, the note is 1-200 characters, the options list holds 60 rows and resolved requests live 90 days.
export const SWAP_REQUEST_DAYS_AHEAD = 14;
export const SWAP_MESSAGE_MAX = 200;
export const SWAP_OPTIONS_MAX = 60;
export const SWAP_RETENTION_DAYS = 90;
// The outgoing row keeps a resolved request for a day.
export const SWAP_FEEDBACK_HOURS = 24;
// Spec 181: the Home card reads at most 30 pending rows and 3 week goals (the totals are counted before the cut).
export const ROUTINE_HOME_PENDING_LIMIT = 30;
export const ROUTINE_HOME_WEEK_GOALS_LIMIT = 3;
// Spec 183: the summary report. The lookback is 12 months, the person route lists at most 500 rows, the highlights 3 rows, and a
// streak is shown from 2 in a row.
export const REPORT_LOOKBACK_MONTHS = 12;
export const REPORT_PERSON_LIMIT = 500;
export const REPORT_HIGHLIGHT_LIMIT = 3;
export const REPORT_STREAK_MIN = 2;
export enum ReportFilter {
  ALL = 'ALL',
  COVERED = 'COVERED',
  MISSED = 'MISSED',
  SKIPPED = 'SKIPPED',
}
export enum ReportKind {
  MONTH = 'MONTH',
  WEEK = 'WEEK',
}
export enum ReportPersonKind {
  FORMER_MEMBER = 'FORMER_MEMBER',
  MEMBER = 'MEMBER',
  VIEWER = 'VIEWER',
}
export enum ReportRelation {
  BY_OTHER_ON_TURN = 'BY_OTHER_ON_TURN',
  IN_PLACE_OF = 'IN_PLACE_OF',
  OWN = 'OWN',
  UNOWNED = 'UNOWNED',
}

// Spec 184: routine templates. 500/60 text limits, at most 100 tasks per template and 50 templates per owner. Groups of the app presets in
// display order.
export const ROUTINE_TEMPLATE_LIMITS = {
  descriptionLength: 500,
  nameLength: 60,
  tasks: 100,
  templates: 50,
} as const;
export enum RoutineTemplateGroup {
  HEALTH = 'HEALTH',
  HOME = 'HOME',
  PET = 'PET',
  STUDY = 'STUDY',
  WORKOUT = 'WORKOUT',
}
// The groups in display order (the enum members are sorted by name, not by this order).
export const ROUTINE_TEMPLATE_GROUPS: RoutineTemplateGroup[] = [
  RoutineTemplateGroup.HOME,
  RoutineTemplateGroup.PET,
  RoutineTemplateGroup.WORKOUT,
  RoutineTemplateGroup.HEALTH,
  RoutineTemplateGroup.STUDY,
];

// Spec 185: rooms of an owner (40 characters, 50 per owner), the mark note, how far back "last done before" may reach,
// when maintenance counts as "soon", and how many days back a floating mark may say it was done.
export const ROUTINE_ROOM_LIMITS = { nameLength: 40, rooms: 50 } as const;
export const ROUTINE_MARK_NOTE_MAX = 200;
export const ROUTINE_LAST_DONE_MAX_YEARS = 10;
export const MAINTENANCE_SOON_DAYS = 30;
export const FLOATING_DONE_ON_BACK_DAYS = 7;

// Spec 186: stock items a task consumes when marked done. AUTO takes the linked quantities, ASK lets the person confirm them.
// At most 5 links per task, a quantity above 0 up to 1,000,000, and the Today "low stock" badge shows from 3 times left.
export enum RoutineStockMode {
  ASK = 'ASK',
  AUTO = 'AUTO',
}
export const ROUTINE_STOCK_LINK_LIMIT = 5;
export const ROUTINE_STOCK_LOW_TIMES = 3;
export const ROUTINE_STOCK_MAX_QUANTITY = 1_000_000;
// Why a linked item was not consumed by a mark: the person turned it off, the link unit differs from the item unit (paused) or the
// item no longer exists.
export type ConsumptionSkipReason = 'MISSING' | 'PAUSED' | 'USER';

// Spec 189: points and rewards between adults. The fixed table by task weight, the limits of rewards, the goal, the note and
// the ledger (pages of 50, up to 24 months back).
export const ROUTINE_POINTS_BY_WEIGHT = { 1: 5, 2: 10, 3: 20, 4: 35, 5: 50 } as const;
export const ROUTINE_POINTS_VALUES = [5, 10, 20, 35, 50] as const;
export const ROUTINE_REWARD_LIMITS = {
  active: 50,
  descriptionLength: 200,
  nameLength: 60,
  pointsMax: 100_000,
  pointsMin: 1,
} as const;
export const ROUTINE_POINTS_GOAL_LIMITS = {
  pointsMax: 1_000_000,
  pointsMin: 1,
  rewardLength: 80,
} as const;
export const ROUTINE_REDEMPTION_TEXT_MAX = 200;
export const ROUTINE_POINTS_LEDGER = { monthsBack: 24, pageSize: 50 } as const;
// The closed months the goal modal shows.
export const ROUTINE_POINTS_GOAL_MONTHS = 3;

// Spec 190: comments on the occurrence (task + date). Text 1-500 visible chars and 10 lines, 200 comments per occurrence, the
// commentable window reaches 182 days ahead, pushes of one occurrence fold inside a 5 minute window, the push excerpt is 80 chars.
export const COMMENT_LIMIT_PER_OCCURRENCE = 200;
export const COMMENT_MAX_LENGTH = 500;
export const COMMENT_MAX_LINES = 10;
export const COMMENT_DAYS_AHEAD = 182;
export const COMMENT_PUSH_GROUP_MINUTES = 5;
export const COMMENT_EXCERPT_MAX = 80;

// Spec 191: daily quantity goals. Amount and step in (0, 100000], the total of a day up to 1,000,000, 100 entries per day, a 30 day
// chart, quick chips are step x [1, 2, 3, 5], the custom unit label takes 1-20 characters.
export const GOAL_MAX_AMOUNT = 100000;
export const GOAL_MAX_TOTAL = 1000000;
export const GOAL_ENTRIES_PER_DAY = 100;
export const GOAL_CHART_DAYS = 30;
export const GOAL_CHIP_MULTIPLIERS = [1, 2, 3, 5] as const;
export const GOAL_UNIT_LABEL_MAX = 20;
