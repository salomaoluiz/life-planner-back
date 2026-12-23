// Spec 173: the 114 recurrence units (own copy: modules do not import each other).
export enum RecurrenceUnit {
  DAY = 'DAY',
  MONTH = 'MONTH',
  WEEK = 'WEEK',
  YEAR = 'YEAR',
}
export enum RoutineDayPeriod {
  AFTERNOON = 'AFTERNOON',
  EVENING = 'EVENING',
  MORNING = 'MORNING',
}
// The 422 codes of the routines API (spec 173 section 7).
export enum RoutineErrorCode {
  ASSIGNEE_DUPLICATED = 'ASSIGNEE_DUPLICATED',
  ASSIGNEE_NOT_ALLOWED = 'ASSIGNEE_NOT_ALLOWED',
  ASSIGNEE_NOT_MEMBER = 'ASSIGNEE_NOT_MEMBER',
  FREQUENCY_INVALID = 'FREQUENCY_INVALID',
  ICON_NOT_FOUND = 'ICON_NOT_FOUND',
  ROUTINE_ARCHIVED = 'ROUTINE_ARCHIVED',
  ROUTINE_LIMIT = 'ROUTINE_LIMIT',
  ROUTINE_NAME_TAKEN = 'ROUTINE_NAME_TAKEN',
  ROUTINE_OWNER_CHANGE_NOT_ALLOWED = 'ROUTINE_OWNER_CHANGE_NOT_ALLOWED',
  TASK_ARCHIVED = 'TASK_ARCHIVED',
  TASK_DATES_INVALID = 'TASK_DATES_INVALID',
  TASK_LIMIT = 'TASK_LIMIT',
  TASK_NAME_TAKEN = 'TASK_NAME_TAKEN',
  TIME_INVALID = 'TIME_INVALID',
}
export enum RoutineFrequencyKind {
  INTERVAL = 'INTERVAL',
  ONCE = 'ONCE',
  TIMES_PER_WEEK = 'TIMES_PER_WEEK',
}
export enum RoutineTimeKind {
  ANY = 'ANY',
  EXACT = 'EXACT',
  PERIOD = 'PERIOD',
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
