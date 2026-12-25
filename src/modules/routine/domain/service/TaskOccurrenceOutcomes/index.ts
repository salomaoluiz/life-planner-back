import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { MarkLite } from '@routine/domain/entity/RoutineTaskMarkEntity';
import {
  HistoryAction,
  HistoryOffScheduleReason,
  OccurrenceStateValue,
  ROUTINE_MARK_WINDOW_DAYS,
  RoutineFrequencyKind,
  RoutineMarkStatus,
} from '@routine/domain/enum';
import { addDays, daysBetween, LocalClock } from '@routine/domain/service/LocalDay';
import { markWindow } from '@routine/domain/service/MarkRules';
import { occurrenceState } from '@routine/domain/service/OccurrenceState';
import { dueDatesBetween, isDueOn } from '@routine/domain/service/RoutineSchedule';
import { HistoryWindow } from '@routine/domain/service/TaskHistoryWindow';

// What the history needs of a task (a `RoutineTaskEntity` fits).
export type OutcomeTask = Pick<
  RoutineTaskEntity,
  'endDate' | 'floating' | 'frequency' | 'scheduleChangedOn' | 'startDate' | 'time'
>;
// One counted due date (INTERVAL and ONCE): its state, and whether it was done ahead of time.
export interface OffScheduleMark {
  date: string;
  reason: HistoryOffScheduleReason;
}
export interface Outcome {
  ahead: boolean;
  closed: boolean;
  date: string;
  // Spec 185: only on a task counting from the last time done. A DONE that came after its due date is `late` (it breaks the
  // streak and weighs against the rate) and carries the days of delay.
  daysLate?: null | number;
  late?: boolean;
  state: OccurrenceStateValue;
}

const CLOSED: OccurrenceStateValue[] = [
  OccurrenceStateValue.DONE,
  OccurrenceStateValue.MISSED,
  OccurrenceStateValue.SKIPPED,
];

function byDue(marks: MarkLite[]): Map<string, MarkLite> {
  return new Map(marks.map((mark) => [mark.dueDate, mark]));
}
// The clock the numbers read: frozen on the archive day (late in the day) when the task is archived.
export function frozenClock(clock: LocalClock, window: HistoryWindow): LocalClock {
  return window.archivedOn === null ? clock : { minutes: 1439, today: window.countUntil };
}
// Spec 182 FR 5-6: every due date from the lower bound to the count-until day with its state (`occurrenceState`, so MISSED is the
// 179 rule), plus the future due dates already done ahead (at most `ROUTINE_MARK_WINDOW_DAYS` days past the count-until day).
// TIMES_PER_WEEK has no due dates (its weeks are in `TaskStreak`).
export function countedOutcomes(input: {
  clock: LocalClock;
  marks: MarkLite[];
  task: OutcomeTask;
  window: HistoryWindow;
}): Outcome[] {
  const { marks, task, window } = input;

  if (task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK) {
    return [];
  }

  const clock = frozenClock(input.clock, window);
  const marked = byDue(marks);
  const outcomes: Outcome[] = dueDatesBetween(task, window.lowerBound, window.countUntil).map(
    (date) => {
      const mark = marked.get(date) ?? null;
      const state = occurrenceState({ clock, dueDate: date, mark, task });

      return {
        ahead: isAhead(mark, date),
        closed: CLOSED.includes(state),
        date,
        ...(task.floating ? lateness(mark, date) : {}),
        state,
      };
    },
  );

  if (window.archivedOn === null) {
    const last = addDays(window.countUntil, ROUTINE_MARK_WINDOW_DAYS);

    for (const date of dueDatesBetween(task, addDays(window.countUntil, 1), last)) {
      const mark = marked.get(date);

      if (mark?.status === RoutineMarkStatus.DONE) {
        outcomes.push({ ahead: true, closed: true, date, state: OccurrenceStateValue.DONE });
      }
    }
  }

  return outcomes;
}
// Spec 182 FR 7: how many days before its due date a DONE mark was made, or undefined.
export function daysEarly(
  mark: null | Pick<MarkLite, 'doneOn' | 'status'>,
  dueDate: string,
): number | undefined {
  if (mark === null || mark.status !== RoutineMarkStatus.DONE || mark.doneOn >= dueDate) {
    return undefined;
  }

  return daysBetween(mark.doneOn, dueDate);
}
// Spec 182 decision 4: UNDO on a mark inside the 7-day window; MARK_DONE and SKIP on an open or missed INTERVAL/ONCE date inside it.
export function dayActions(input: {
  clock: LocalClock;
  date: string;
  mark: null | Pick<MarkLite, 'status'>;
  readOnly: boolean;
  state: OccurrenceStateValue;
  task: Pick<OutcomeTask, 'frequency'>;
}): HistoryAction[] {
  const { clock, date, mark, readOnly, state } = input;
  const window = markWindow(clock.today);

  if (readOnly || date < window.from || date > window.to) {
    return [];
  }

  if (mark !== null) {
    return [HistoryAction.UNDO];
  }

  const repeats = input.task.frequency.kind !== RoutineFrequencyKind.TIMES_PER_WEEK;
  const open = state === OccurrenceStateValue.OVERDUE || state === OccurrenceStateValue.MISSED;

  return repeats && open ? [HistoryAction.MARK_DONE, HistoryAction.SKIP] : [];
}
// Spec 182 FR 8: a mark on a day that is not a due date of the current schedule, or before the count-from day, is shown apart and
// never counted. TIMES_PER_WEEK has no fixed days: only a mark before the count-from day or after the end date is off schedule.
export function offScheduleMarks(input: {
  marks: MarkLite[];
  task: OutcomeTask;
  window: HistoryWindow;
}): OffScheduleMark[] {
  const { marks, task, window } = input;
  const reason =
    task.scheduleChangedOn === null
      ? HistoryOffScheduleReason.NOT_DUE
      : HistoryOffScheduleReason.BEFORE_SCHEDULE_CHANGE;
  const timesPerWeek = task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK;

  return marks
    .filter((mark) => {
      if (mark.dueDate < window.countFrom) {
        return true;
      }

      return timesPerWeek
        ? task.endDate !== null && mark.dueDate > task.endDate
        : !isDueOn(task, mark.dueDate);
    })
    .map((mark) => ({ date: mark.dueDate, reason }))
    .sort((left, right) => left.date.localeCompare(right.date));
}

// Spec 185: a DONE mark made after its due date is late by that many days.
function isAhead(mark: MarkLite | null, dueDate: string): boolean {
  return mark !== null && mark.status === RoutineMarkStatus.DONE && mark.doneOn < dueDate;
}
function lateness(
  mark: MarkLite | null,
  dueDate: string,
): Required<Pick<Outcome, 'daysLate' | 'late'>> {
  const late = mark !== null && mark.status === RoutineMarkStatus.DONE && mark.doneOn > dueDate;

  return { daysLate: late ? daysBetween(dueDate, mark.doneOn) : null, late };
}
