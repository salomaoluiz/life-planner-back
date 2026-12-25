import { HistoryPeriod, OccurrenceStateValue, RoutineFrequencyKind } from '@routine/domain/enum';
import { historyPeriodStart, HistoryWindow } from '@routine/domain/service/TaskHistoryWindow';
import { Outcome, OutcomeTask } from '@routine/domain/service/TaskOccurrenceOutcomes';
import { WeekOutcome } from '@routine/domain/service/TaskStreak';

export interface PeriodResult {
  cutByCountFrom: boolean;
  done: number;
  from: string;
  key: HistoryPeriod;
  missed: number;
  rate: null | number;
  skipped: number;
  to: string;
  unit: 'OCCURRENCE' | 'WEEK';
}

// Spec 182 FR 14: done / (done + missed) as a whole percent, rounded half up; null when nothing closed counts.
export function roundRate(done: number, missed: number): null | number {
  const total = done + missed;

  return total === 0 ? null : Math.floor((done * 100) / total + 0.5);
}
// Spec 182 FR 14-15: the closed times of a period. INTERVAL counts due dates inside it (a future done-ahead date is outside); a
// TIMES_PER_WEEK counts the ended weeks whose Sunday is inside it plus the current week when it is on goal (`skipped` is 0).
export function completion(input: {
  key: HistoryPeriod;
  outcomes: Outcome[];
  task: Pick<OutcomeTask, 'frequency'>;
  weeks: WeekOutcome[];
  window: HistoryWindow;
}): PeriodResult {
  const { key, outcomes, weeks, window } = input;
  const { cutByCountFrom, from } = historyPeriodStart(key, window);
  const to = window.countUntil;
  const weekly = input.task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK;
  const counted: Pick<Outcome, 'late' | 'state'>[] = weekly
    ? weeks.filter((week) => week.closed && (week.sunday > to || week.sunday >= from))
    : outcomes.filter((outcome) => outcome.closed && outcome.date >= from && outcome.date <= to);
  function count(state: OccurrenceStateValue): number {
    return counted.filter((outcome) => outcome.state === state).length;
  }
  // Spec 185: counting from the last time done nothing is missed; the rate is the DONE on time over every DONE.
  const late = counted.filter((outcome) => outcome.late === true).length;
  const done = count(OccurrenceStateValue.DONE);
  const missed = count(OccurrenceStateValue.MISSED);

  return {
    cutByCountFrom,
    done,
    from,
    key,
    missed,
    rate: roundRate(done - late, missed + late),
    skipped: count(OccurrenceStateValue.SKIPPED),
    to,
    unit: weekly ? 'WEEK' : 'OCCURRENCE',
  };
}
