import {
  RecurrenceUnit,
  ROUTINE_DEFAULT_COLOR,
  ROUTINE_INTERVAL_LIMITS,
  RoutineDayPeriod,
  RoutineErrorCode,
  RoutineFrequencyKind,
  RoutineTimeKind,
} from './index';

describe('routine enums', () => {
  it('SHOULD keep the value sets of the contract', () => {
    expect(Object.values(RoutineFrequencyKind)).toEqual(['INTERVAL', 'ONCE', 'TIMES_PER_WEEK']);
    expect(Object.values(RoutineTimeKind)).toEqual(['ANY', 'EXACT', 'PERIOD']);
    expect(Object.values(RoutineDayPeriod)).toEqual(['AFTERNOON', 'EVENING', 'MORNING']);
    expect(Object.values(RecurrenceUnit)).toEqual(['DAY', 'MONTH', 'WEEK', 'YEAR']);
  });

  it('SHOULD list every 422 code of the contract', () => {
    expect(Object.values(RoutineErrorCode).sort()).toEqual(
      [
        'ASSIGNEE_DUPLICATED',
        'ASSIGNEE_NOT_ALLOWED',
        'ASSIGNEE_NOT_MEMBER',
        'FREQUENCY_INVALID',
        'ICON_NOT_FOUND',
        'ROUTINE_ARCHIVED',
        'ROUTINE_LIMIT',
        'ROUTINE_NAME_TAKEN',
        'ROUTINE_OWNER_CHANGE_NOT_ALLOWED',
        'TASK_ARCHIVED',
        'TASK_DATES_INVALID',
        'TASK_LIMIT',
        'TASK_NAME_TAKEN',
        'TIME_INVALID',
      ].sort(),
    );
  });

  it('SHOULD use the 114 interval limits AND a #RRGGBB default color', () => {
    expect(ROUTINE_INTERVAL_LIMITS).toEqual({ DAY: 365, MONTH: 24, WEEK: 52, YEAR: 10 });
    expect(ROUTINE_DEFAULT_COLOR).toMatch(/^#[0-9A-F]{6}$/);
  });
});
