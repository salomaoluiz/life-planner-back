import { MarkLite } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { OccurrenceStateValue, RoutineMarkStatus } from '@routine/domain/enum';
import { addDays, weekBounds } from '@routine/domain/service/LocalDay';
import { weekTarget } from '@routine/domain/service/RoutineSchedule';
import { HistoryWindow } from '@routine/domain/service/TaskHistoryWindow';
import { Outcome, OutcomeTask } from '@routine/domain/service/TaskOccurrenceOutcomes';

export interface RecordResult {
  capped: boolean;
  from: null | string;
  length: number;
  to: null | string;
}
export interface StreakResult {
  brokenOn: null | string;
  capped: boolean;
  current: number;
  since: null | string;
}
// One Monday-to-Sunday week of a TIMES_PER_WEEK task, dated at its Monday.
export interface WeekOutcome extends Outcome {
  done: number;
  skipped: number;
  sunday: string;
}

// Spec 182 and 185: a MISSED occurrence, or a DONE that came late (counting from the last time done), breaks the run.
function breaks(outcome: Outcome): boolean {
  return outcome.state === OccurrenceStateValue.MISSED || outcome.late === true;
}
function weekState(onGoal: boolean, ended: boolean): OccurrenceStateValue {
  if (onGoal) {
    return OccurrenceStateValue.DONE;
  }

  return ended ? OccurrenceStateValue.MISSED : OccurrenceStateValue.PENDING;
}
// Spec 182 FR 11-12 and 179: a week counts only when it lies inside the life of the task and the lower bound: its Monday on or after
// the lower bound and its Sunday on or before the end date. An ended week below the target is MISSED (skips do not fill the goal);
// the current week is DONE once on goal, else open (passed over).
export function weekOutcomes(input: {
  marks: MarkLite[];
  task: OutcomeTask;
  window: HistoryWindow;
}): WeekOutcome[] {
  const { marks, task, window } = input;
  const target = weekTarget(task);

  if (target === null) {
    return [];
  }

  const first = weekBounds(window.lowerBound).from;
  const start = first < window.lowerBound ? addDays(first, 7) : first;
  const last = weekBounds(window.countUntil).from;
  const weeks: WeekOutcome[] = [];

  for (let monday = start; monday <= last; monday = addDays(monday, 7)) {
    const sunday = addDays(monday, 6);

    if (task.endDate !== null && sunday > task.endDate) {
      break;
    }

    const inWeek = marks.filter((mark) => mark.dueDate >= monday && mark.dueDate <= sunday);
    const done = inWeek.filter((mark) => mark.status === RoutineMarkStatus.DONE).length;
    const skipped = inWeek.length - done;
    const ended = sunday < window.countUntil;
    const state = weekState(done >= target, ended);

    weeks.push({
      ahead: false,
      closed: state !== OccurrenceStateValue.PENDING,
      date: monday,
      done,
      skipped,
      state,
      sunday,
    });
  }

  return weeks;
}
// Spec 182 FR 10-13: the current streak (newest closed back to the lower bound: DONE +1, SKIPPED and open passed over, the first
// MISSED stops it) and the record (the longest such run, the most recent on a tie).
export function streakAndRecord(input: { outcomes: Outcome[]; window: HistoryWindow }): {
  record: RecordResult;
  streak: StreakResult;
} {
  const { outcomes, window } = input;

  return { record: record(outcomes, window), streak: streak(outcomes, window) };
}

function record(outcomes: Outcome[], window: HistoryWindow): RecordResult {
  let best: RecordResult = { capped: false, from: null, length: 0, to: null };
  let run: RecordResult = { capped: false, from: null, length: 0, to: null };
  let missBefore = false;

  function close(): void {
    if (run.length > 0 && run.length >= best.length) {
      best = run;
    }

    run = { capped: false, from: null, length: 0, to: null };
  }

  for (const outcome of outcomes) {
    if (breaks(outcome)) {
      close();
      missBefore = true;
    } else if (outcome.state === OccurrenceStateValue.DONE) {
      run = {
        capped: !missBefore && window.lowerBoundIsLookback,
        from: run.from ?? outcome.date,
        length: run.length + 1,
        to: outcome.date,
      };
    }
  }

  close();

  return best;
}
function streak(outcomes: Outcome[], window: HistoryWindow): StreakResult {
  let current = 0;
  let since: null | string = null;
  let missedOn: null | string = null;

  for (let index = outcomes.length - 1; index >= 0; index -= 1) {
    const outcome = outcomes[index];

    if (breaks(outcome)) {
      missedOn = outcome.date;
      break;
    }

    if (outcome.state === OccurrenceStateValue.DONE) {
      current += 1;
      since = outcome.date;
    }
  }

  return {
    brokenOn: current === 0 ? missedOn : null,
    capped: missedOn === null && window.lowerBoundIsLookback && current > 0,
    current,
    since,
  };
}
