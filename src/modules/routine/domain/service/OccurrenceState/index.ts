import {
  OccurrenceStateValue,
  PERIOD_END_MINUTES,
  RoutineDayPeriod,
  RoutineMarkStatus,
  RoutineTimeKind,
} from '@routine/domain/enum';
import { LocalClock } from '@routine/domain/service/LocalDay';
import { TaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';

export type OccurrencePeriod = 'ANY' | RoutineDayPeriod;

const NOON = 720;
const SIX_PM = 1080;

function timeMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);

  return hours * 60 + minutes;
}

// Spec 174 FR 19: PERIOD keeps its period; EXACT is morning before 12:00, afternoon until 17:59, evening after.
export function occurrencePeriod(time: TaskTimeOfDay): OccurrencePeriod {
  if (time.kind === RoutineTimeKind.PERIOD) {
    return time.period;
  }

  if (time.kind === RoutineTimeKind.ANY) {
    return 'ANY';
  }

  const minutes = timeMinutes(time.time);

  if (minutes < NOON) {
    return RoutineDayPeriod.MORNING;
  }

  return minutes < SIX_PM ? RoutineDayPeriod.AFTERNOON : RoutineDayPeriod.EVENING;
}

// Spec 174 FR 18: marked wins; past days are overdue; today is late when the time (or the period end) has passed.
export function occurrenceState(input: {
  clock: LocalClock;
  dueDate: string;
  mark: { status: RoutineMarkStatus } | null;
  time: TaskTimeOfDay;
}): OccurrenceStateValue {
  const { clock, dueDate, mark, time } = input;

  if (mark) {
    return mark.status === RoutineMarkStatus.DONE
      ? OccurrenceStateValue.DONE
      : OccurrenceStateValue.SKIPPED;
  }

  if (dueDate < clock.today) {
    return OccurrenceStateValue.OVERDUE;
  }

  if (dueDate > clock.today) {
    return OccurrenceStateValue.PENDING;
  }

  const late =
    time.kind === RoutineTimeKind.EXACT
      ? clock.minutes > timeMinutes(time.time)
      : time.kind === RoutineTimeKind.PERIOD && clock.minutes >= PERIOD_END_MINUTES[time.period];

  return late ? OccurrenceStateValue.OVERDUE : OccurrenceStateValue.PENDING;
}
