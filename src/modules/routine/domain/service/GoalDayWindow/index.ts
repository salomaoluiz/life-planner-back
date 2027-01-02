import { ROUTINE_MARK_WINDOW_DAYS, RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { addDays, LocalClock } from '@routine/domain/service/LocalDay';
import { isDueOn, ScheduledTask } from '@routine/domain/service/RoutineSchedule';

export type GoalWindowTask = { scheduleChangedOn: null | string } & ScheduledTask;

// Spec 182: the first day that counts (the start date, or the day the due dates last changed when later).
function countFromOf(task: Pick<GoalWindowTask, 'scheduleChangedOn' | 'startDate'>): string {
  return task.scheduleChangedOn !== null && task.scheduleChangedOn > task.startDate
    ? task.scheduleChangedOn
    : task.startDate;
}
// Spec 191 FR 7: the due dates of [today - 7, today] on or after `countFrom` (newest first).
function allowedDates(task: GoalWindowTask, clock: LocalClock): string[] {
  const dates: string[] = [];

  for (let back = 0; back <= ROUTINE_MARK_WINDOW_DAYS; back += 1) {
    const date = addDays(clock.today, -back);

    if (reason(task, date, clock) === null) {
      dates.push(date);
    }
  }

  return dates;
}
function assertDate(task: GoalWindowTask, dueDate: string, clock: LocalClock): void {
  const found = reason(task, dueDate, clock);

  if (found !== null) {
    throw new RoutineError(
      RoutineErrorCode.GOAL_DATE_NOT_ALLOWED,
      'The date does not take entries',
      { reason: found },
    );
  }
}
function reason(
  task: GoalWindowTask,
  dueDate: string,
  clock: LocalClock,
): 'BEFORE_START' | 'FUTURE' | 'NOT_DUE' | 'TOO_OLD' | null {
  if (dueDate > clock.today) {
    return 'FUTURE';
  }

  if (dueDate < addDays(clock.today, -ROUTINE_MARK_WINDOW_DAYS)) {
    return 'TOO_OLD';
  }

  if (dueDate < countFromOf(task) || (task.endDate !== null && dueDate > task.endDate)) {
    return 'BEFORE_START';
  }

  return isDueOn(task, dueDate) ? null : 'NOT_DUE';
}

export const GoalDayWindow = { allowedDates, assertDate, countFromOf };
