import { RecurrenceUnit, RoutineFrequencyKind } from '@routine/domain/enum';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';

export type ExpensePlanEligibility = { ok: false; reason: 'FREQUENCY' | 'WEEKDAYS' } | { ok: true };

// Spec 188 FR 1: the schedule of the task must fit ONE finance series (unit + interval only): INTERVAL tasks with a DAY, MONTH or
// YEAR unit, and WEEK tasks with no weekday mask or exactly one weekday. ONCE and TIMES_PER_WEEK have no interval rhythm.
export function planEligibility(frequency: TaskFrequency): ExpensePlanEligibility {
  if (frequency.kind !== RoutineFrequencyKind.INTERVAL) {
    return { ok: false, reason: 'FREQUENCY' };
  }
  if (frequency.unit === RecurrenceUnit.WEEK && frequency.weekdays.length > 1) {
    return { ok: false, reason: 'WEEKDAYS' };
  }

  return { ok: true };
}
// The rule of the series an eligible task drives (`null` for a frequency that has none).
export function seriesRule(
  frequency: TaskFrequency,
): { interval: number; unit: RecurrenceUnit } | null {
  return frequency.kind === RoutineFrequencyKind.INTERVAL
    ? { interval: frequency.interval, unit: frequency.unit }
    : null;
}
