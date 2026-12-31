import { RecurrenceUnit, RoutineFrequencyKind } from '@routine/domain/enum';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';

interface ScheduleShape {
  frequency: TaskFrequency;
  startDate: string;
}

function normalized(frequency: TaskFrequency): string {
  if (frequency.kind === RoutineFrequencyKind.INTERVAL && frequency.unit === RecurrenceUnit.WEEK) {
    return JSON.stringify({
      ...frequency,
      weekdays: [...frequency.weekdays].sort((a, b) => a - b),
    });
  }

  return JSON.stringify(frequency);
}

// Spec 182 FR 26: true when an edit moves the due dates (frequency or start date), so the history counts from the edit day.
// The order of the weekdays is not a change.
export function changesDueDates(before: ScheduleShape, after: ScheduleShape): boolean {
  return (
    before.startDate !== after.startDate ||
    normalized(before.frequency) !== normalized(after.frequency)
  );
}
