import { DayTask } from '@routine/domain/entity/DayTask';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  MISSED_STREAK_LOOKBACK_DAYS,
  MISSED_STREAK_THRESHOLD,
  OccurrenceStateValue,
  RoutineAssignmentMode,
  RoutineFrequencyKind,
  RoutineMarkStatus,
  RoutineScheduleMode,
} from '@routine/domain/enum';
import { addDays, LocalClock, weekBounds } from '@routine/domain/service/LocalDay';
import { computedOwnerOn, ownerOn } from '@routine/domain/service/OccurrenceOwner';
import { occurrenceState } from '@routine/domain/service/OccurrenceState';
import { dueDatesBetween, weekTarget } from '@routine/domain/service/RoutineSchedule';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// What the closed occurrences read of a mark (a `RoutineTaskMarkEntity` or a `ReportMark` fits).
export interface ClosedOccurrence {
  dueDate: string;
  outcome: ClosedOutcome;
  ownerUserId: null | string;
  taskId: string;
}
export type ClosedOutcome = 'DONE' | 'MISSED' | 'SKIPPED';
export interface MissedAlert {
  count: number;
  // Newest first; the API returns at most ALERT_DUE_DATES_MAX of them.
  dueDates: string[];
  userId: string;
}
export type StreakMark = Pick<
  RoutineTaskMarkEntity,
  'dueDate' | 'status' | 'taskId' | 'turnUserId'
>;

// Spec 179 FR 17-21: the closed occurrences (done, skipped or missed) of the last 60 days of a family task, and the ended
// TIMES_PER_WEEK weeks as one occurrence each, dated at their Sunday. Personal and archived tasks give nothing.
export function closedOccurrences(input: {
  clock: LocalClock;
  marks: StreakMark[];
  overrides: ReadonlyMap<string, RoutineTurnOverride>;
  task: DayTask;
  today: string;
}): ClosedOccurrence[] {
  const { clock, overrides, task, today } = input;

  if (
    task.routine.ownerType !== OwnerType.FAMILY ||
    task.archivedAt !== null ||
    task.routine.archived ||
    // Spec 185: a task counting from the last time done is never missed.
    task.floating !== undefined ||
    task.scheduleMode === RoutineScheduleMode.FROM_LAST_DONE
  ) {
    return [];
  }

  const marks = input.marks.filter((mark) => mark.taskId === task.id);
  const from = addDays(today, -MISSED_STREAK_LOOKBACK_DAYS);
  const rotation = task.assignmentMode === RoutineAssignmentMode.ROTATION ? task.rotation : null;

  if (task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK) {
    return endedWeeks({ from, marks, rotation, task, today });
  }

  if (task.frequency.kind !== RoutineFrequencyKind.INTERVAL) {
    return [];
  }

  const markByDate = new Map(marks.map((mark) => [mark.dueDate, mark]));
  const result: ClosedOccurrence[] = [];

  for (const dueDate of dueDatesBetween(
    task,
    from < task.startDate ? task.startDate : from,
    today,
  )) {
    const mark = markByDate.get(dueDate) ?? null;
    const state = occurrenceState({ clock, dueDate, mark, task });
    const outcome = outcomeOf(state);

    if (outcome === null) {
      continue;
    }

    result.push({
      dueDate,
      outcome,
      ownerUserId: mark?.turnUserId ?? ownerOn(task, rotation, overrides, dueDate),
      taskId: task.id,
    });
  }

  return result;
}

function outcomeOf(state: OccurrenceStateValue): ClosedOutcome | null {
  if (state === OccurrenceStateValue.DONE) {
    return 'DONE';
  }

  if (state === OccurrenceStateValue.SKIPPED) {
    return 'SKIPPED';
  }

  return state === OccurrenceStateValue.MISSED ? 'MISSED' : null;
}

// A week counts when it ended (its Sunday is before today), is inside the 60 days and lies fully inside the task life.
function endedWeeks(input: {
  from: string;
  marks: StreakMark[];
  rotation: Parameters<typeof computedOwnerOn>[1];
  task: DayTask;
  today: string;
}): ClosedOccurrence[] {
  const { from, marks, rotation, task, today } = input;
  const target = weekTarget(task) as number;
  const result: ClosedOccurrence[] = [];

  for (
    let sunday = addDays(weekBounds(today).from, -1);
    sunday >= from;
    sunday = addDays(sunday, -7)
  ) {
    const monday = addDays(sunday, -6);

    if (monday < task.startDate || (task.endDate !== null && sunday > task.endDate)) {
      continue;
    }

    const done = marks.filter(
      (mark) =>
        mark.status === RoutineMarkStatus.DONE && mark.dueDate >= monday && mark.dueDate <= sunday,
    ).length;

    result.push({
      dueDate: sunday,
      outcome: done < target ? 'MISSED' : 'DONE',
      ownerUserId: computedOwnerOn(task, rotation, monday),
      taskId: task.id,
    });
  }

  return result;
}

// Spec 179 FR 18-19: per current member, newest first, each MISSED adds one and the first DONE (by anyone) or SKIPPED stops.
export function buildAlerts(input: {
  closed: ClosedOccurrence[];
  memberIds: ReadonlySet<string>;
  taskId: string;
}): MissedAlert[] {
  const { closed, memberIds, taskId } = input;
  const alerts: MissedAlert[] = [];

  for (const userId of [...memberIds].sort()) {
    const own = closed
      .filter((item) => item.taskId === taskId && item.ownerUserId === userId)
      .sort((a, b) => b.dueDate.localeCompare(a.dueDate));
    const dueDates: string[] = [];

    for (const item of own) {
      if (item.outcome !== 'MISSED') {
        break;
      }

      dueDates.push(item.dueDate);
    }

    if (dueDates.length >= MISSED_STREAK_THRESHOLD) {
      alerts.push({ count: dueDates.length, dueDates, userId });
    }
  }

  return alerts;
}
