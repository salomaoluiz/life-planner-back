import {
  RecurrenceUnit,
  ROUTINE_INTERVAL_LIMITS,
  ROUTINE_TIMES_PER_WEEK_MAX,
  RoutineErrorCode,
  RoutineFrequencyKind,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';

export interface ParseFrequencyOptions {
  // Spec 185: the task counts from the last time done (INTERVAL only; a WEEK interval carries no weekdays).
  floating?: boolean;
}
export type TaskFrequency =
  | {
      interval: number;
      kind: RoutineFrequencyKind.INTERVAL;
      unit: Exclude<RecurrenceUnit, RecurrenceUnit.WEEK>;
    }
  | {
      interval: number;
      kind: RoutineFrequencyKind.INTERVAL;
      unit: RecurrenceUnit.WEEK;
      // ISO weekdays 1-7; [] = no fixed days (only a FROM_LAST_DONE task, spec 185).
      weekdays: number[];
    }
  | { kind: RoutineFrequencyKind.ONCE }
  | { kind: RoutineFrequencyKind.TIMES_PER_WEEK; timesPerWeek: number };

function invalid(message: string): RoutineError {
  return new RoutineError(RoutineErrorCode.FREQUENCY_INVALID, message);
}
function onlyKeys(raw: Record<string, unknown>, allowed: string[]): void {
  const extra = Object.keys(raw).filter((key) => !allowed.includes(key));

  if (extra.length > 0) {
    throw invalid(`Unexpected fields: ${extra.join(', ')}`);
  }
}
function parseInterval(raw: Record<string, unknown>, floating: boolean): TaskFrequency {
  const unit = raw.unit;
  const interval = raw.interval;

  if (!Object.values(RecurrenceUnit).includes(unit as RecurrenceUnit)) {
    throw invalid('Unknown unit');
  }

  const checkedUnit = unit as RecurrenceUnit;

  if (
    typeof interval !== 'number' ||
    !Number.isInteger(interval) ||
    interval < 1 ||
    interval > ROUTINE_INTERVAL_LIMITS[checkedUnit]
  ) {
    throw invalid('Interval out of range');
  }

  if (checkedUnit !== RecurrenceUnit.WEEK) {
    onlyKeys(raw, ['interval', 'kind', 'unit']);

    return { interval, kind: RoutineFrequencyKind.INTERVAL, unit: checkedUnit };
  }

  if (floating) {
    // Spec 185: counting from the last time done has no fixed weekdays.
    onlyKeys(raw, ['interval', 'kind', 'unit']);

    return {
      interval,
      kind: RoutineFrequencyKind.INTERVAL,
      unit: RecurrenceUnit.WEEK,
      weekdays: [],
    };
  }

  onlyKeys(raw, ['interval', 'kind', 'unit', 'weekdays']);

  return {
    interval,
    kind: RoutineFrequencyKind.INTERVAL,
    unit: RecurrenceUnit.WEEK,
    weekdays: parseWeekdays(raw.weekdays),
  };
}
function parseWeekdays(raw: unknown): number[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 7) {
    throw invalid('Weekdays must be a non-empty list');
  }

  const days = raw as unknown[];
  const valid = days.every(
    (day) => typeof day === 'number' && Number.isInteger(day) && day >= 1 && day <= 7,
  );

  if (!valid) {
    throw invalid('Weekdays are ISO numbers 1 to 7');
  }

  const sorted = [...(days as number[])].sort((a, b) => a - b);

  if (sorted.some((day, index) => index > 0 && day === sorted[index - 1])) {
    throw invalid('Weekdays must be distinct');
  }

  return sorted;
}

// Spec 173 FR 6-7: the shape of `frequency`; anything else is FREQUENCY_INVALID.
export function parseTaskFrequency(
  raw: unknown,
  options: ParseFrequencyOptions = {},
): TaskFrequency {
  const floating = options.floating === true;

  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw invalid('Frequency must be an object');
  }

  const value = raw as Record<string, unknown>;

  if (floating && value.kind !== RoutineFrequencyKind.INTERVAL) {
    throw new RoutineError(
      RoutineErrorCode.SCHEDULE_MODE_NOT_ALLOWED,
      'Counting from the last time done needs an interval frequency',
    );
  }

  switch (value.kind) {
    case RoutineFrequencyKind.INTERVAL:
      return parseInterval(value, floating);
    case RoutineFrequencyKind.ONCE:
      onlyKeys(value, ['kind']);

      return { kind: RoutineFrequencyKind.ONCE };
    case RoutineFrequencyKind.TIMES_PER_WEEK: {
      onlyKeys(value, ['kind', 'timesPerWeek']);
      const times = value.timesPerWeek;

      if (
        typeof times !== 'number' ||
        !Number.isInteger(times) ||
        times < 1 ||
        times > ROUTINE_TIMES_PER_WEEK_MAX
      ) {
        throw invalid('Times per week is 1 to 6');
      }

      return { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: times };
    }
    default:
      throw invalid('Unknown frequency kind');
  }
}
