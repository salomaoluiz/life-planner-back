import { MarkLite, RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { HistoryPeriod, RoutineFrequencyKind } from '@routine/domain/enum';
import { LocalClock } from '@routine/domain/service/LocalDay';
import { completion, PeriodResult } from '@routine/domain/service/TaskCompletion';
import { DoerCount, doers } from '@routine/domain/service/TaskDoers';
import { HistoryWindow } from '@routine/domain/service/TaskHistoryWindow';
import {
  countedOutcomes,
  Outcome,
  OutcomeTask,
} from '@routine/domain/service/TaskOccurrenceOutcomes';
import {
  RecordResult,
  streakAndRecord,
  StreakResult,
  WeekOutcome,
  weekOutcomes,
} from '@routine/domain/service/TaskStreak';

export interface TaskStats {
  closedInLookback: number;
  coveredCount: null | number;
  doers: DoerCount[] | null;
  period: PeriodResult;
  record: RecordResult;
  streak: StreakResult;
}
// What the routine detail chips show.
export interface TaskSummary {
  // Spec 185: the open date of a task counting from the last time done (set by the summary use case, absent otherwise).
  nextDueDate?: null | string;
  rate30: null | number;
  streak: number;
  streakCapped: boolean;
}

interface Core {
  outcomes: Outcome[];
  record: RecordResult;
  streak: StreakResult;
  weeks: WeekOutcome[];
}

function core(input: {
  clock: LocalClock;
  marks: MarkLite[];
  task: OutcomeTask;
  window: HistoryWindow;
}): Core {
  const weekly = input.task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK;
  const outcomes = countedOutcomes(input);
  const weeks = weekly ? weekOutcomes(input) : [];

  return {
    outcomes,
    weeks,
    ...streakAndRecord({ outcomes: weekly ? weeks : outcomes, window: input.window }),
  };
}

// Spec 182: the ONE composer of the numbers; the history route and the routine detail chips both read it, so the 30 day rate
// and the streak cannot drift. ONCE has no numbers (null).
export function buildTaskStats(input: {
  clock: LocalClock;
  key?: HistoryPeriod;
  marks: RoutineTaskMarkEntity[];
  task: OutcomeTask;
  window: HistoryWindow;
  withDoers: boolean;
}): null | TaskStats {
  const { task, window } = input;

  if (task.frequency.kind === RoutineFrequencyKind.ONCE) {
    return null;
  }

  const { outcomes, record, streak, weeks } = core(input);
  const period = completion({
    key: input.key ?? HistoryPeriod.D30,
    outcomes,
    task,
    weeks,
    window,
  });
  const people = input.withDoers ? doers({ marks: input.marks, period, window }) : null;
  function closed(list: Outcome[]): number {
    return list.filter((outcome) => outcome.closed).length;
  }

  return {
    closedInLookback: closed(
      (task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK ? weeks : outcomes).filter(
        (outcome) => outcome.date <= window.countUntil,
      ),
    ),
    coveredCount: people?.coveredCount ?? null,
    doers: people?.doers ?? null,
    period,
    record,
    streak,
  };
}
// The streak and the 30 day rate for the routine detail (null for ONCE).
export function summarize(input: {
  clock: LocalClock;
  marks: MarkLite[];
  task: OutcomeTask;
  window: HistoryWindow;
}): null | TaskSummary {
  const { task, window } = input;

  if (task.frequency.kind === RoutineFrequencyKind.ONCE) {
    return null;
  }

  const { outcomes, streak, weeks } = core(input);

  return {
    rate30: completion({ key: HistoryPeriod.D30, outcomes, task, weeks, window }).rate,
    streak: streak.current,
    streakCapped: streak.capped,
  };
}
