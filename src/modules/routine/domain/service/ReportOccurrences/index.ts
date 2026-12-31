import { DayTask } from '@routine/domain/entity/DayTask';
import { ReportMark } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  OccurrenceStateValue,
  RoutineFrequencyKind,
  RoutineMarkStatus,
} from '@routine/domain/enum';
import { addDays, dayIn, LocalClock, weekBounds } from '@routine/domain/service/LocalDay';
import { computedOwnerOn, hasOwner, ownerOn } from '@routine/domain/service/OccurrenceOwner';
import { HistoryWindow } from '@routine/domain/service/TaskHistoryWindow';
import {
  countedOutcomes,
  daysEarly,
  OutcomeTask,
} from '@routine/domain/service/TaskOccurrenceOutcomes';
import { weekOutcomes } from '@routine/domain/service/TaskStreak';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export type ReportOutcome = 'DONE' | 'MISSED' | 'SKIPPED';
// One closed time of a task: an occurrence (its due date) or a TIMES_PER_WEEK week (dated at its Sunday).
export interface ReportUnit {
  // True when a DONE occurrence was marked before its due date.
  ahead: boolean;
  // Days before the due date, only on a DONE mark done ahead.
  date: string;
  daysEarly: null | number;
  // Who did it (the mark of an occurrence; null on a week and on a missed or skipped one).
  doneById: null | string;
  kind: 'OCCURRENCE' | 'WEEK';
  // Spec 185: a DONE of a task counting from the last time done that came after its due date. It is a done time that weighs
  // against the rate like a miss does, but it is never counted as missed.
  late?: boolean;
  outcome: ReportOutcome;
  ownerUserId: null | string;
  routineId: string;
  routineOwner: OwnerType;
  taskId: string;
}
// One DONE mark that counts (an occurrence mark, or a mark inside a closed week); the load and the covering read these.
export interface DoneEntry {
  date: string;
  doneById: null | string;
  // The due date of the mark itself (the week Sunday is in `date` for a weekly task).
  markDate: string;
  ownerUserId: null | string;
  routineId: string;
  routineOwner: OwnerType;
  taskId: string;
  // `mark.weight ?? task.weight`; null on a personal routine.
  weekly: boolean;
  weight: null | number;
}
export interface ReportUnits {
  entries: DoneEntry[];
  units: ReportUnit[];
  // Any family task (not weekly) of the input has no fixed owner.
  unownedTasks: boolean;
}

function earlier(left: null | string, right: null | string): null | string {
  if (left === null) {
    return right;
  }

  return right === null || left < right ? left : right;
}
// Spec 183 decision 9: one window per task whose lower bound is the earlier counting start (the weekly one reaches back to the
// Monday of `from`) and whose end is the archive day or `until`; a past period reads its last weeks as ended (`until + 1`).
function toOutcome(state: OccurrenceStateValue): null | ReportOutcome {
  if (state === OccurrenceStateValue.DONE) {
    return 'DONE';
  }

  if (state === OccurrenceStateValue.SKIPPED) {
    return 'SKIPPED';
  }

  return state === OccurrenceStateValue.MISSED ? 'MISSED' : null;
}
function windowOf(input: {
  clock: LocalClock;
  from: string;
  task: DayTask;
  timeZone: string;
  until: string;
}): HistoryWindow {
  const { clock, from, task, timeZone, until } = input;
  const weekly = task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK;
  const archivedOn = earlier(
    task.archivedAt ? dayIn(timeZone, task.archivedAt) : null,
    task.routine.archivedAt ? dayIn(timeZone, task.routine.archivedAt) : null,
  );
  const countFrom =
    task.scheduleChangedOn !== null && task.scheduleChangedOn > task.startDate
      ? task.scheduleChangedOn
      : task.startDate;
  const horizon = weekly && until < clock.today ? addDays(until, 1) : until;
  const countUntil = archivedOn !== null && archivedOn < horizon ? archivedOn : horizon;
  const start = weekly ? weekBounds(from).from : from;

  return {
    archivedOn,
    countFrom,
    countUntil,
    lookbackStart: from,
    lowerBound: countFrom > start ? countFrom : start,
    lowerBoundIsLookback: false,
  };
}

// Spec 183 FR 5-10: every closed time of the tasks from `from` to `until` with its owner, plus the DONE marks that count. Pure:
// the caller decides which unit belongs to the period (by date) and which to the previous one.
export function buildReportUnits(input: {
  clock: LocalClock;
  from: string;
  marks: ReportMark[];
  overrides: ReadonlyMap<string, RoutineTurnOverride>;
  tasks: DayTask[];
  timeZone: string;
  until: string;
}): ReportUnits {
  const { clock, overrides } = input;
  const byTask = new Map<string, ReportMark[]>();

  for (const mark of input.marks) {
    byTask.set(mark.taskId, [...(byTask.get(mark.taskId) ?? []), mark]);
  }

  const result: ReportUnits = { entries: [], units: [], unownedTasks: false };

  for (const task of input.tasks) {
    const family = task.routine.ownerType === OwnerType.FAMILY;
    const weekly = task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK;
    const marks = byTask.get(task.id) ?? [];
    const window = windowOf({
      clock,
      from: input.from,
      task,
      timeZone: input.timeZone,
      until: input.until,
    });
    const base = {
      routineId: task.routine.id,
      routineOwner: task.routine.ownerType,
      taskId: task.id,
    };
    function ownerFor(date: string, mark: null | ReportMark): null | string {
      if (!family) {
        return task.routine.ownerId;
      }

      return mark?.turnUserId ?? ownerOn(task, task.rotation, overrides, date);
    }

    if (family && !weekly && !hasOwner(task, task.rotation)) {
      result.unownedTasks = true;
    }

    if (weekly) {
      readWeeks({ base, family, marks, result, task, window });
      continue;
    }

    const byDue = new Map(marks.map((mark) => [mark.dueDate, mark]));

    for (const outcome of countedOutcomes({ clock, marks, task: task as OutcomeTask, window })) {
      const state = toOutcome(outcome.state);

      if (!outcome.closed || state === null) {
        continue;
      }

      const mark = byDue.get(outcome.date) ?? null;
      const ownerUserId = ownerFor(outcome.date, mark);
      const done = state === 'DONE';
      const early = done ? daysEarly(mark, outcome.date) : undefined;

      result.units.push({
        ...base,
        ahead: outcome.ahead,
        date: outcome.date,
        daysEarly: early ?? null,
        doneById: done ? (mark?.doneById ?? null) : null,
        kind: 'OCCURRENCE',
        ...(done && outcome.late ? { late: true } : {}),
        outcome: state,
        ownerUserId,
      });

      if (done) {
        result.entries.push({
          ...base,
          date: outcome.date,
          doneById: mark?.doneById ?? null,
          markDate: outcome.date,
          ownerUserId,
          weekly: false,
          weight: family ? (mark?.weight ?? task.weight) : null,
        });
      }
    }
  }

  return result;
}

// A TIMES_PER_WEEK task: one unit per closed week (dated at its Sunday, owned by the Monday turn) and one entry per DONE mark of it.
function readWeeks(input: {
  base: Pick<ReportUnit, 'routineId' | 'routineOwner' | 'taskId'>;
  family: boolean;
  marks: ReportMark[];
  result: ReportUnits;
  task: DayTask;
  window: HistoryWindow;
}): void {
  const { base, family, marks, result, task, window } = input;

  for (const week of weekOutcomes({ marks, task, window })) {
    if (!week.closed) {
      continue;
    }

    const ownerUserId = family
      ? computedOwnerOn(task, task.rotation, week.date)
      : task.routine.ownerId;
    const done = week.state === OccurrenceStateValue.DONE;

    result.units.push({
      ...base,
      ahead: false,
      date: week.sunday,
      daysEarly: null,
      doneById: null,
      kind: 'WEEK',
      outcome: done ? 'DONE' : 'MISSED',
      ownerUserId,
    });

    for (const mark of marks) {
      if (
        mark.status === RoutineMarkStatus.DONE &&
        mark.dueDate >= week.date &&
        mark.dueDate <= week.sunday
      ) {
        result.entries.push({
          ...base,
          date: week.sunday,
          doneById: mark.doneById,
          markDate: mark.dueDate,
          ownerUserId,
          weekly: true,
          weight: family ? (mark.weight ?? task.weight) : null,
        });
      }
    }
  }
}
