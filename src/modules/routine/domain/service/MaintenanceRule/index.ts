import { RecurrenceUnit, RoutineFrequencyKind, RoutineScheduleMode } from '@routine/domain/enum';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';

export interface MaintenanceState {
  // true: `value` is the computed default; false: `value` is the stored choice of the owner.
  automatic: boolean;
  value: boolean;
}

// Intervals that come back "every few weeks or longer": a month or more.
const DAYS_AS_MAINTENANCE = 30;
const WEEKS_AS_MAINTENANCE = 4;

function byFrequency(frequency: TaskFrequency): boolean {
  if (frequency.kind !== RoutineFrequencyKind.INTERVAL) {
    return false;
  }

  switch (frequency.unit) {
    case RecurrenceUnit.DAY:
      return frequency.interval >= DAYS_AS_MAINTENANCE;
    case RecurrenceUnit.MONTH:
    case RecurrenceUnit.YEAR:
      return true;
    case RecurrenceUnit.WEEK:
      return frequency.interval >= WEEKS_AS_MAINTENANCE;
  }
}
// Spec 185 FR 18: a stored choice always wins; without one a task is maintenance when it counts from the last time done or its
// interval is a month or more (`DAY` 30+, `WEEK` 4+, `MONTH`, `YEAR`). `ONCE` and `TIMES_PER_WEEK` never are.
export function isMaintenance(input: {
  frequency: TaskFrequency;
  maintenance: boolean | null;
  scheduleMode: RoutineScheduleMode;
}): MaintenanceState {
  if (input.maintenance !== null) {
    return { automatic: false, value: input.maintenance };
  }

  return {
    automatic: true,
    value:
      input.scheduleMode === RoutineScheduleMode.FROM_LAST_DONE || byFrequency(input.frequency),
  };
}
