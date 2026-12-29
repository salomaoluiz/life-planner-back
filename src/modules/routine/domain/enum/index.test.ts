import {
  PERIOD_END_MINUTES,
  RecurrenceUnit,
  ROUTINE_DEFAULT_COLOR,
  ROUTINE_INTERVAL_LIMITS,
  ROUTINE_MARK_NAMESPACE,
  ROUTINE_MARK_WINDOW_DAYS,
  ROUTINE_TASK_WEIGHT,
  RoutineAssignmentMode,
  RoutineDayPeriod,
  RoutineErrorCode,
  RoutineFrequencyKind,
  RoutineMarkStatus,
  RoutineRotationUnit,
  RoutineSkipReasonKey,
  RoutineTimeKind,
} from './index';

describe('routine enums', () => {
  it('SHOULD keep the value sets of the contract', () => {
    expect(Object.values(RoutineFrequencyKind)).toEqual(['INTERVAL', 'ONCE', 'TIMES_PER_WEEK']);
    expect(Object.values(RoutineTimeKind)).toEqual(['ANY', 'EXACT', 'PERIOD']);
    expect(Object.values(RoutineDayPeriod)).toEqual(['AFTERNOON', 'EVENING', 'MORNING']);
    expect(Object.values(RecurrenceUnit)).toEqual(['DAY', 'MONTH', 'WEEK', 'YEAR']);
    expect(Object.values(RoutineAssignmentMode)).toEqual(['ASSIGNEES', 'ROTATION']);
    expect(Object.values(RoutineRotationUnit)).toEqual(['MONTH', 'OCCURRENCE', 'WEEK']);
  });

  it('SHOULD list every 422 code of the contract', () => {
    expect(Object.values(RoutineErrorCode).sort()).toEqual(
      [
        'ASSIGNEE_DUPLICATED',
        'ASSIGNEE_NOT_ALLOWED',
        'ASSIGNEE_NOT_MEMBER',
        'DATE_OUT_OF_RANGE',
        'FREQUENCY_INVALID',
        'ICON_NOT_FOUND',
        'MARK_DATE_NOT_DUE',
        'MARK_DATE_OUT_OF_RANGE',
        'MARK_DONE_BY_INVALID',
        'ROTATION_MEMBER_DUPLICATED',
        'ROTATION_MEMBER_NOT_MEMBER',
        'ROTATION_MEMBERS_COUNT',
        'ROTATION_NOT_ALLOWED',
        'ROTATION_START_INVALID',
        'ROTATION_UNIT_INVALID',
        'ROTATION_WITH_ASSIGNEES',
        'ROUTINE_ARCHIVED',
        'ROUTINE_LIMIT',
        'ROUTINE_NAME_TAKEN',
        'ROUTINE_OWNER_CHANGE_NOT_ALLOWED',
        'SKIP_REASON_TOO_LONG',
        'TASK_ARCHIVED',
        'TASK_ASSIGNEES_CHANGED',
        'TASK_DATES_INVALID',
        'TASK_LIMIT',
        'TASK_NAME_TAKEN',
        'TIME_INVALID',
        'WEEK_NOT_MONDAY',
        'WEEK_OUT_OF_RANGE',
        'WEEK_TARGET_REACHED',
        'WEIGHT_INVALID',
        'WEIGHT_NOT_ALLOWED',
      ].sort(),
    );
  });

  it('SHOULD use the 114 interval limits AND a #RRGGBB default color', () => {
    expect(ROUTINE_INTERVAL_LIMITS).toEqual({ DAY: 365, MONTH: 24, WEEK: 52, YEAR: 10 });
    expect(ROUTINE_DEFAULT_COLOR).toMatch(/^#[0-9A-F]{6}$/);
  });

  it('SHOULD keep the mark enums AND constants of spec 174', () => {
    expect(Object.values(RoutineMarkStatus)).toEqual(['DONE', 'SKIPPED']);
    expect(Object.values(RoutineSkipReasonKey)).toEqual(['NO_TIME', 'NOT_NEEDED', 'TRAVELING']);
    expect(ROUTINE_MARK_WINDOW_DAYS).toBe(7);
    expect(ROUTINE_MARK_NAMESPACE).toMatch(/^[0-9a-f-]{36}$/);
    expect(ROUTINE_TASK_WEIGHT).toEqual({ DEFAULT: 2, MAX: 5, MIN: 1 });
    expect(PERIOD_END_MINUTES).toEqual({ AFTERNOON: 1080, EVENING: 1440, MORNING: 720 });
  });
});
