import { FloatingState } from '@routine/domain/entity/RoutineTaskEntity';
import {
  RecurrenceUnit,
  RoutineFrequencyKind,
  RoutineMarkStatus,
  RoutineScheduleMode,
} from '@routine/domain/enum';
import {
  addCalendarInterval,
  floatingOpenDate,
  isoWeekday,
  openDateOf,
  ScheduledTask,
} from '@routine/domain/service/RoutineSchedule';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';

export type { FloatingState };
export { addCalendarInterval as addInterval, floatingOpenDate as openDate, openDateOf };

// What `attach` reads of a mark: the three columns of the anchor and, on the latest row, the rotation counter.
export interface AttachMark {
  closedSinceRotation?: number;
  doneOn: string;
  dueDate: string;
  status: RoutineMarkStatus;
}
export type FloatingCandidate = {
  lastDoneBefore: null | string;
  scheduleMode: RoutineScheduleMode;
} & ScheduledTask;

// Spec 185 FR 4-6: the day the next date counts from: the day it was done (a skip counts its due date), else the "last done
// before" the owner typed, else nothing (the start date is then the open date).
export function anchorOf(
  mark: null | Pick<AttachMark, 'doneOn' | 'dueDate' | 'status'>,
  lastDoneBefore: null | string,
): null | string {
  if (mark === null) {
    return lastDoneBefore;
  }

  return mark.status === RoutineMarkStatus.DONE ? mark.doneOn : mark.dueDate;
}

// The same interval as a plain calendar frequency: a WEEK interval keeps the weekday of the open date.
export function asCalendar(frequency: TaskFrequency, open: string): TaskFrequency {
  return frequency.kind === RoutineFrequencyKind.INTERVAL && frequency.unit === RecurrenceUnit.WEEK
    ? { ...frequency, weekdays: [isoWeekday(open)] }
    : frequency;
}

// Spec 185: the task with its floating state built from the loaded marks of THAT task (the latest one by due date gives the
// anchor and the rotation counter); a CALENDAR task comes back as the same object.
export function attach<T extends FloatingCandidate>(task: T, marks: AttachMark[]): T {
  if (task.scheduleMode !== RoutineScheduleMode.FROM_LAST_DONE) {
    return task;
  }

  const latest = marks.reduce<AttachMark | null>(
    (best, mark) => (best === null || mark.dueDate > best.dueDate ? mark : best),
    null,
  );

  return {
    ...task,
    floating: {
      anchor: anchorOf(latest, task.lastDoneBefore),
      closedSinceRotation: latest?.closedSinceRotation ?? 0,
      markDates: new Set(marks.map((mark) => mark.dueDate)),
    },
  };
}

// What the Mark done modal and the mark write preview: the open date once the task is done on `doneOn`.
export function nextAfterMark(
  task: Pick<ScheduledTask, 'frequency'>,
  mark: { doneOn: string },
): string {
  return addCalendarInterval(mark.doneOn, task.frequency);
}

// The open date and the next ones (`count` dates, on or after `from` when given), never past the end date.
export function projectedDates(task: ScheduledTask, count: number, from?: string): string[] {
  const open = openDateOf(task);

  if (open === null) {
    return [];
  }

  const dates: string[] = [];

  for (let step = 0; dates.length < count; step += 1) {
    const day = addCalendarInterval(open, task.frequency, step);

    if (task.endDate !== null && day > task.endDate) {
      break;
    }

    if (from === undefined || day >= from) {
      dates.push(day);
    }
  }

  return dates;
}

// Spec 185: only the open date of an attached task can be swapped or skipped in a batch; the other tasks keep every date.
export function onlyOpenDate(task: ScheduledTask, dates: string[]): string[] {
  if (!task.floating) {
    return dates;
  }

  const open = openDateOf(task);

  return dates.filter((date) => date === open);
}
