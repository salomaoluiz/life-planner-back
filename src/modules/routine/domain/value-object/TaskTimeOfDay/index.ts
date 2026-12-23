import { RoutineDayPeriod, RoutineErrorCode, RoutineTimeKind } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';

export type TaskTimeOfDay =
  | { kind: RoutineTimeKind.ANY }
  | { kind: RoutineTimeKind.EXACT; time: string }
  | { kind: RoutineTimeKind.PERIOD; period: RoutineDayPeriod };

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function invalid(message: string): RoutineError {
  return new RoutineError(RoutineErrorCode.TIME_INVALID, message);
}
function onlyKeys(raw: Record<string, unknown>, allowed: string[]): void {
  if (Object.keys(raw).some((key) => !allowed.includes(key))) {
    throw invalid('Unexpected fields');
  }
}

// Spec 173 FR 11: exactly one of a time, a period or any time; extra fields are TIME_INVALID.
export function parseTaskTimeOfDay(raw: unknown): TaskTimeOfDay {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw invalid('Time must be an object');
  }

  const value = raw as Record<string, unknown>;

  switch (value.kind) {
    case RoutineTimeKind.ANY:
      onlyKeys(value, ['kind']);

      return { kind: RoutineTimeKind.ANY };
    case RoutineTimeKind.EXACT:
      onlyKeys(value, ['kind', 'time']);

      if (typeof value.time !== 'string' || !TIME_PATTERN.test(value.time)) {
        throw invalid('Time is HH:MM');
      }

      return { kind: RoutineTimeKind.EXACT, time: value.time };
    case RoutineTimeKind.PERIOD:
      onlyKeys(value, ['kind', 'period']);

      if (!Object.values(RoutineDayPeriod).includes(value.period as RoutineDayPeriod)) {
        throw invalid('Unknown period');
      }

      return { kind: RoutineTimeKind.PERIOD, period: value.period as RoutineDayPeriod };
    default:
      throw invalid('Unknown time kind');
  }
}
