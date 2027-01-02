import {
  COMMENT_DAYS_AHEAD,
  COMMENT_EXCERPT_MAX,
  COMMENT_LIMIT_PER_OCCURRENCE,
  COMMENT_MAX_LENGTH,
  COMMENT_MAX_LINES,
  COMMENT_PUSH_GROUP_MINUTES,
  FLOATING_DONE_ON_BACK_DAYS,
  GOAL_CHART_DAYS,
  GOAL_CHIP_MULTIPLIERS,
  GOAL_ENTRIES_PER_DAY,
  GOAL_MAX_AMOUNT,
  GOAL_MAX_TOTAL,
  GOAL_UNIT_LABEL_MAX,
  MAINTENANCE_SOON_DAYS,
  PERIOD_END_MINUTES,
  RecurrenceUnit,
  REPORT_HIGHLIGHT_LIMIT,
  REPORT_LOOKBACK_MONTHS,
  REPORT_PERSON_LIMIT,
  REPORT_STREAK_MIN,
  ROUTINE_DEFAULT_COLOR,
  ROUTINE_HOME_PENDING_LIMIT,
  ROUTINE_HOME_WEEK_GOALS_LIMIT,
  ROUTINE_INTERVAL_LIMITS,
  ROUTINE_LAST_DONE_MAX_YEARS,
  ROUTINE_MARK_NAMESPACE,
  ROUTINE_MARK_NOTE_MAX,
  ROUTINE_MARK_WINDOW_DAYS,
  ROUTINE_NOTICE_NAMES,
  ROUTINE_NOTICES_DAYS_AHEAD,
  ROUTINE_NOTICES_UPCOMING_MAX,
  ROUTINE_OVERDUE_PUSH_MINUTES,
  ROUTINE_POINTS_BY_WEIGHT,
  ROUTINE_REMINDER_WINDOW_MINUTES,
  ROUTINE_REWARD_LIMITS,
  ROUTINE_ROOM_LIMITS,
  ROUTINE_STOCK_LINK_LIMIT,
  ROUTINE_STOCK_LOW_TIMES,
  ROUTINE_STOCK_MAX_QUANTITY,
  ROUTINE_TASK_WEIGHT,
  ROUTINE_TEMPLATE_GROUPS,
  ROUTINE_TEMPLATE_LIMITS,
  RoutineAssignmentMode,
  RoutineDayPeriod,
  RoutineErrorCode,
  RoutineFrequencyKind,
  RoutineGoalUnit,
  RoutineMarkStatus,
  RoutineRedemptionStatus,
  RoutineRotationUnit,
  RoutineScheduleMode,
  RoutineSkipReasonKey,
  RoutineStockMode,
  RoutineSwapKind,
  RoutineSwapResolution,
  RoutineSwapStatus,
  RoutineTemplateGroup,
  RoutineTimeKind,
  RoutineTurnOverrideSource,
  SWAP_MESSAGE_MAX,
  SWAP_OPTIONS_MAX,
  SWAP_REQUEST_DAYS_AHEAD,
  SWAP_RETENTION_DAYS,
  SwapNotAllowedReason,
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
        'COMMENT_INVALID',
        'COMMENT_LIMIT',
        'COMMENT_NOT_FOUND',
        'CONSUMPTION_ITEM_NOT_LINKED',
        'DATE_OUT_OF_RANGE',
        'DONE_ON_INVALID',
        'FREQUENCY_INVALID',
        'GOAL_DATE_NOT_ALLOWED',
        'GOAL_ENTRY_LIMIT',
        'GOAL_ENTRY_NOT_FOUND',
        'GOAL_FREQUENCY_NOT_ALLOWED',
        'GOAL_INVALID',
        'GOAL_NOT_SET',
        'GOAL_PERSONAL_ONLY',
        'GOAL_TASK_USE_ENTRIES',
        'ICON_NOT_FOUND',
        'LAST_DONE_INVALID',
        'MARK_DATE_NOT_DUE',
        'MARK_DATE_OUT_OF_RANGE',
        'MARK_DONE_BY_INVALID',
        'MARK_NOT_ALLOWED',
        'MARK_NOT_LATEST',
        'MESSAGE_TOO_LONG',
        'MENTION_NOT_ALLOWED',
        'MONTH_OUT_OF_RANGE',
        'NOT_COMMENT_AUTHOR',
        'NOT_ALLOWED_OWN_REQUEST',
        'NOT_ENOUGH_POINTS',
        'NOTE_NOT_ALLOWED',
        'NOTE_TOO_LONG',
        'OCCURRENCE_NOT_FOUND',
        'OCCURRENCE_SKIPPED',
        'OWNER_NOT_MEMBER',
        'PERIOD_OUT_OF_RANGE',
        'PERIOD_START_INVALID',
        'POINTS_DISABLED',
        'REDEMPTION_NOT_OPEN',
        'REWARD_ARCHIVED',
        'REWARD_LIMIT',
        'REWARD_NAME_TAKEN',
        'ROTATION_MEMBER_DUPLICATED',
        'ROTATION_MEMBER_NOT_MEMBER',
        'ROTATION_MEMBERS_COUNT',
        'ROTATION_NOT_ALLOWED',
        'ROTATION_START_INVALID',
        'ROTATION_UNIT_INVALID',
        'ROTATION_UNIT_NOT_ALLOWED',
        'ROTATION_WITH_ASSIGNEES',
        'ROOM_LIMIT',
        'ROOM_NAME_TAKEN',
        'ROOM_NOT_IN_OWNER',
        'ROOM_ORDER_INVALID',
        'ROUTINE_ARCHIVED',
        'ROUTINE_LIMIT',
        'ROUTINE_NAME_TAKEN',
        'ROUTINE_OWNER_CHANGE_NOT_ALLOWED',
        'ROUTINE_TEMPLATE_EMPTY',
        'ROUTINE_TEMPLATE_LIMIT',
        'ROUTINE_TEMPLATE_NAME_TAKEN',
        'ROUTINE_TEMPLATE_NOTHING_TO_ADD',
        'SCHEDULE_MODE_NOT_ALLOWED',
        'SKIP_REASON_TOO_LONG',
        'STOCK_ITEM_NOT_FOUND',
        'STOCK_ITEM_NOT_IN_OWNER',
        'STOCK_LINK_DUPLICATE',
        'STOCK_LINK_LIMIT',
        'STOCK_QUANTITY_INVALID',
        'SWAP_COUNTERPART_INVALID',
        'SWAP_NOT_ALLOWED',
        'SWAP_REQUEST_NOT_OPEN',
        'SWAP_REQUEST_STALE',
        'SWAP_TARGET_INVALID',
        'SWAP_TARGET_REQUIRED',
        'TASK_ARCHIVED',
        'TASK_ASSIGNEES_CHANGED',
        'TASK_DATES_INVALID',
        'TASK_LIMIT',
        'TASK_NAME_TAKEN',
        'TASK_NOT_IN_ROUTINE',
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

  it('SHOULD keep the swap enums AND constants of spec 177', () => {
    expect(Object.values(RoutineSwapKind)).toEqual(['PASS', 'SWAP']);
    expect(Object.values(RoutineSwapStatus).sort()).toEqual(
      ['ACCEPTED', 'CANCELLED', 'EXPIRED', 'OPEN', 'REFUSED'].sort(),
    );
    expect(Object.values(RoutineSwapResolution).sort()).toEqual(
      ['BY_REQUESTER', 'MARKED', 'MEMBER_LEFT', 'SUPERSEDED', 'TASK_EDITED', 'TIME'].sort(),
    );
    expect(Object.values(RoutineTurnOverrideSource)).toEqual(['DIRECT', 'REQUEST']);
    expect(Object.values(SwapNotAllowedReason).sort()).toEqual(
      [
        'ALREADY_REQUESTED',
        'ASSIGNMENT_MODE',
        'MARKED',
        'MISSED',
        'NOT_FAMILY',
        'NOT_OWNER',
        'OUT_OF_RANGE',
        'OVERDUE',
        'TIMES_PER_WEEK',
      ].sort(),
    );
    expect([
      SWAP_REQUEST_DAYS_AHEAD,
      SWAP_MESSAGE_MAX,
      SWAP_OPTIONS_MAX,
      SWAP_RETENTION_DAYS,
    ]).toEqual([14, 200, 60, 90]);
  });

  it('SHOULD keep the notice constants of spec 180', () => {
    expect([
      ROUTINE_OVERDUE_PUSH_MINUTES,
      ROUTINE_NOTICES_DAYS_AHEAD,
      ROUTINE_NOTICES_UPCOMING_MAX,
      ROUTINE_NOTICE_NAMES,
      ROUTINE_REMINDER_WINDOW_MINUTES,
    ]).toEqual([60, 7, 20, 3, 60]);
  });

  it('SHOULD keep the home card limits of spec 181', () => {
    expect([ROUTINE_HOME_PENDING_LIMIT, ROUTINE_HOME_WEEK_GOALS_LIMIT]).toEqual([30, 3]);
  });
});

describe('spec 183 report constants', () => {
  it('SHOULD keep the report limits AND the period codes', () => {
    expect([
      REPORT_LOOKBACK_MONTHS,
      REPORT_PERSON_LIMIT,
      REPORT_HIGHLIGHT_LIMIT,
      REPORT_STREAK_MIN,
    ]).toEqual([12, 500, 3, 2]);
    expect(RoutineErrorCode.PERIOD_START_INVALID).toBe('PERIOD_START_INVALID');
    expect(RoutineErrorCode.PERIOD_OUT_OF_RANGE).toBe('PERIOD_OUT_OF_RANGE');
  });
});

describe('spec 184 template constants', () => {
  it('SHOULD keep the template limits and the group order', () => {
    expect(ROUTINE_TEMPLATE_LIMITS).toEqual({
      descriptionLength: 500,
      nameLength: 60,
      tasks: 100,
      templates: 50,
    });
    expect(ROUTINE_TEMPLATE_GROUPS).toEqual(['HOME', 'PET', 'WORKOUT', 'HEALTH', 'STUDY']);
    expect([...ROUTINE_TEMPLATE_GROUPS].sort()).toEqual(Object.values(RoutineTemplateGroup).sort());
  });
});

describe('spec 185 constants', () => {
  it('SHOULD list the schedule modes AND the room, note and maintenance limits', () => {
    expect(Object.values(RoutineScheduleMode)).toEqual(['CALENDAR', 'FROM_LAST_DONE']);
    expect(ROUTINE_ROOM_LIMITS).toEqual({ nameLength: 40, rooms: 50 });
    expect(ROUTINE_MARK_NOTE_MAX).toBe(200);
    expect(ROUTINE_LAST_DONE_MAX_YEARS).toBe(10);
    expect(MAINTENANCE_SOON_DAYS).toBe(30);
    expect(FLOATING_DONE_ON_BACK_DAYS).toBe(7);
  });
});

describe('spec 186 constants', () => {
  it('SHOULD list the stock modes AND the link limits', () => {
    expect(Object.values(RoutineStockMode)).toEqual(['ASK', 'AUTO']);
    expect(ROUTINE_STOCK_LINK_LIMIT).toBe(5);
    expect(ROUTINE_STOCK_LOW_TIMES).toBe(3);
    expect(ROUTINE_STOCK_MAX_QUANTITY).toBe(1_000_000);
  });

  it('SHOULD define the six stock error codes', () => {
    for (const code of [
      'STOCK_LINK_LIMIT',
      'STOCK_LINK_DUPLICATE',
      'STOCK_QUANTITY_INVALID',
      'STOCK_ITEM_NOT_IN_OWNER',
      'STOCK_ITEM_NOT_FOUND',
      'CONSUMPTION_ITEM_NOT_LINKED',
    ]) {
      expect(RoutineErrorCode[code as keyof typeof RoutineErrorCode]).toBe(code);
    }
  });

  it('SHOULD keep the points constants AND the redemption statuses of spec 189', () => {
    expect(ROUTINE_POINTS_BY_WEIGHT).toEqual({ 1: 5, 2: 10, 3: 20, 4: 35, 5: 50 });
    expect(Object.values(RoutineRedemptionStatus).sort()).toEqual([
      'CANCELLED',
      'CONFIRMED',
      'REFUSED',
      'REQUESTED',
    ]);
    expect(ROUTINE_REWARD_LIMITS).toMatchObject({ active: 50, nameLength: 60, pointsMax: 100_000 });
  });

  it('SHOULD keep the comment constants of spec 190', () => {
    expect(COMMENT_LIMIT_PER_OCCURRENCE).toBe(200);
    expect(COMMENT_MAX_LENGTH).toBe(500);
    expect(COMMENT_MAX_LINES).toBe(10);
    expect(COMMENT_DAYS_AHEAD).toBe(182);
    expect(COMMENT_PUSH_GROUP_MINUTES).toBe(5);
    expect(COMMENT_EXCERPT_MAX).toBe(80);
  });
});

describe('spec 191 goal enums', () => {
  it('has the nine goal units', () => {
    expect(Object.values(RoutineGoalUnit).sort()).toEqual(
      ['CUSTOM', 'GLASSES', 'HOURS', 'KM', 'MINUTES', 'ML', 'PAGES', 'STEPS', 'TIMES'].sort(),
    );
  });

  it.each([
    'GOAL_DATE_NOT_ALLOWED',
    'GOAL_ENTRY_LIMIT',
    'GOAL_ENTRY_NOT_FOUND',
    'GOAL_FREQUENCY_NOT_ALLOWED',
    'GOAL_INVALID',
    'GOAL_NOT_SET',
    'GOAL_PERSONAL_ONLY',
    'GOAL_TASK_USE_ENTRIES',
    'OCCURRENCE_SKIPPED',
  ])('has the error code %s with its own value', (code) => {
    expect((RoutineErrorCode as Record<string, string>)[code]).toBe(code);
  });

  it('has the goal limits', () => {
    expect([
      GOAL_MAX_AMOUNT,
      GOAL_MAX_TOTAL,
      GOAL_ENTRIES_PER_DAY,
      GOAL_CHART_DAYS,
      GOAL_UNIT_LABEL_MAX,
    ]).toEqual([100000, 1000000, 100, 30, 20]);
    expect(GOAL_CHIP_MULTIPLIERS).toEqual([1, 2, 3, 5]);
  });
});
