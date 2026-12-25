import { MISSED_AFTER_DAYS, MissedBy, RoutineFrequencyKind } from '@routine/domain/enum';
import { addDays } from '@routine/domain/service/LocalDay';
import { nextDueAfter, ScheduledTask } from '@routine/domain/service/RoutineSchedule';

// Spec 179 FR 1: the day an unmarked occurrence becomes missed: the next due date of the same task or 7 days after, whichever
// comes first. ONCE, TIMES_PER_WEEK and (spec 185) a task counting from the last time done never become missed.
export function isMissed(input: {
  clock: { today: string };
  dueDate: string;
  mark: unknown;
  task: ScheduledTask;
}): boolean {
  if (input.mark) {
    return false;
  }

  const missed = missedDay(input.task, input.dueDate);

  return missed !== null && input.clock.today >= missed.day;
}
export function missedDay(
  task: ScheduledTask,
  dueDate: string,
): { by: MissedBy; day: string } | null {
  if (task.floating || task.frequency.kind !== RoutineFrequencyKind.INTERVAL) {
    return null;
  }

  const limit = addDays(dueDate, MISSED_AFTER_DAYS);
  const next = nextDueAfter(task, dueDate);

  if (next !== null && next < limit) {
    return { by: MissedBy.NEXT_OCCURRENCE, day: next };
  }

  return { by: MissedBy.DAYS_LIMIT, day: limit };
}
