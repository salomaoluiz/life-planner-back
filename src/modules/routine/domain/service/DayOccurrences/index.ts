import { DayTask } from '@routine/domain/entity/DayTask';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import {
  OccurrenceStateValue,
  ROUTINE_MARK_WINDOW_DAYS,
  ROUTINE_UPCOMING_LIMIT,
  RoutineAssignmentMode,
  RoutineDayPeriod,
  RoutineFrequencyKind,
  RoutineMarkStatus,
  RoutineRotationUnit,
  RoutineTimeKind,
} from '@routine/domain/enum';
import { addDays, LocalClock, weekBounds } from '@routine/domain/service/LocalDay';
import { occurrenceState } from '@routine/domain/service/OccurrenceState';
import { nextAfter, turnOn } from '@routine/domain/service/RotationTurn';
import { nameKey } from '@routine/domain/service/RoutineRules';
import { dueDatesBetween, isDueOn, weekTarget } from '@routine/domain/service/RoutineSchedule';

export interface DayResult {
  items: OccurrenceData[];
  previous: OccurrenceData[];
  summary: { done: number; due: number; skipped: number };
  upcoming: OccurrenceData[];
  weekGoals: OccurrenceData[];
}
export interface OccurrenceData {
  dueDate: string;
  mark: null | RoutineTaskMarkEntity;
  // Spec 175: the next due day and its person, only for a rotation by occurrence.
  rotationNext: { date: string; userId: string } | null;
  state: OccurrenceStateValue;
  task: DayTask;
  // Spec 175: the person whose turn it is (the stored one when marked); null without a rotation.
  turnUserId: null | string;
  week: { done: number; target: number } | null;
}

const PERIOD_RANK: Record<RoutineDayPeriod, number> = {
  [RoutineDayPeriod.AFTERNOON]: 1,
  [RoutineDayPeriod.EVENING]: 2,
  [RoutineDayPeriod.MORNING]: 0,
};

function byDueDate(a: OccurrenceData, b: OccurrenceData): number {
  return a.dueDate.localeCompare(b.dueDate) || byOrder(a, b);
}
function byOrder(a: OccurrenceData, b: OccurrenceData): number {
  return (
    sortKey(a.task).localeCompare(sortKey(b.task)) ||
    nameKey(a.task.routine.name).localeCompare(nameKey(b.task.routine.name)) ||
    nameKey(a.task.name).localeCompare(nameKey(b.task.name)) ||
    a.task.id.localeCompare(b.task.id)
  );
}
function isActiveOn(task: DayTask, date: string): boolean {
  return date >= task.startDate && (task.endDate === null || date <= task.endDate);
}
function keyOf(taskId: string, dueDate: string): string {
  return `${taskId}|${dueDate}`;
}
// FR 21: EXACT by time, then PERIOD (morning to evening), then ANY.
function sortKey(task: DayTask): string {
  const time = task.time;

  if (time.kind === RoutineTimeKind.EXACT) {
    return `0-${time.time}`;
  }

  return time.kind === RoutineTimeKind.PERIOD ? `1-${PERIOD_RANK[time.period]}` : '2';
}

// Spec 175 FR 11-12: a marked occurrence keeps the stored turn, an unmarked one gets the computed turn of its date.
export function rotationFields(
  task: DayTask | RoutineTaskEntity,
  dueDate: string,
  mark: null | RoutineTaskMarkEntity,
): Pick<OccurrenceData, 'rotationNext' | 'turnUserId'> {
  const rotation = task.assignmentMode === RoutineAssignmentMode.ROTATION ? task.rotation : null;

  if (rotation === null) {
    return { rotationNext: null, turnUserId: mark?.turnUserId ?? null };
  }

  return {
    rotationNext:
      rotation.unit === RoutineRotationUnit.OCCURRENCE ? nextAfter(task, rotation, dueDate) : null,
    turnUserId: mark ? mark.turnUserId : turnOn(task, rotation, dueDate),
  };
}

// Spec 174 FR 8-12, 20-25 (data part): the occurrences of a day from the active tasks, the marks and the user's clock.
export function build(input: {
  clock: LocalClock;
  date: string;
  marks: RoutineTaskMarkEntity[];
  tasks: DayTask[];
}): DayResult {
  const { clock, date, marks, tasks } = input;
  const today = clock.today;
  const isToday = date === today;
  const markByKey = new Map(marks.map((mark) => [keyOf(mark.taskId, mark.dueDate), mark]));
  const items: OccurrenceData[] = [];
  const previous: OccurrenceData[] = [];
  const upcoming: OccurrenceData[] = [];
  const weekGoals: OccurrenceData[] = [];

  function occurrence(
    task: DayTask,
    dueDate: string,
    week: OccurrenceData['week'] = null,
  ): OccurrenceData {
    const mark = markByKey.get(keyOf(task.id, dueDate)) ?? null;
    // TIMES_PER_WEEK has no fixed day: unmarked, it is only late on its own day.
    const floating = week !== null && !mark && dueDate !== today;
    const state = floating
      ? OccurrenceStateValue.PENDING
      : occurrenceState({ clock, dueDate, mark, time: task.time });

    return { dueDate, mark, state, task, week, ...rotationFields(task, dueDate, mark) };
  }

  for (const task of tasks) {
    const kind = task.frequency.kind;

    if (kind === RoutineFrequencyKind.TIMES_PER_WEEK) {
      placeWeekly(task);
      continue;
    }

    if (isDueOn(task, date)) {
      items.push(occurrence(task, date));
    }

    if (!isToday) {
      continue;
    }

    const pastFrom =
      kind === RoutineFrequencyKind.ONCE
        ? task.startDate
        : addDays(today, -ROUTINE_MARK_WINDOW_DAYS);

    for (const dueDate of dueDatesBetween(task, pastFrom, addDays(today, -1))) {
      if (!markByKey.has(keyOf(task.id, dueDate))) {
        previous.push(occurrence(task, dueDate));
      }
    }

    for (const dueDate of dueDatesBetween(
      task,
      addDays(today, 1),
      addDays(today, ROUTINE_MARK_WINDOW_DAYS),
    )) {
      if (!markByKey.has(keyOf(task.id, dueDate))) {
        upcoming.push(occurrence(task, dueDate));
      }
    }
  }

  // Decision 5: the task stays in `items` while the week target is open or the day holds its own mark; otherwise one
  // week-goal entry (the latest DONE mark of the week).
  function placeWeekly(task: DayTask): void {
    const target = weekTarget(task) as number;

    if (!isActiveOn(task, date)) {
      return;
    }

    const week = weekBounds(date);
    const done = marks
      .filter(
        (mark) =>
          mark.taskId === task.id &&
          mark.status === RoutineMarkStatus.DONE &&
          mark.dueDate >= week.from &&
          mark.dueDate <= week.to,
      )
      .sort((a, b) => b.markedAt.getTime() - a.markedAt.getTime());
    const counters = { done: done.length, target };

    if (markByKey.has(keyOf(task.id, date)) || done.length < target) {
      items.push(occurrence(task, date, counters));

      return;
    }

    weekGoals.push({
      dueDate: done[0].dueDate,
      mark: done[0],
      state: OccurrenceStateValue.DONE,
      task,
      week: counters,
      ...rotationFields(task, done[0].dueDate, done[0]),
    });
  }

  items.sort(byOrder);
  previous.sort(byDueDate);
  upcoming.sort(byDueDate);
  weekGoals.sort(byOrder);

  const skipped = items.filter((item) => item.state === OccurrenceStateValue.SKIPPED).length;

  return {
    items,
    previous,
    summary: {
      done: items.filter((item) => item.state === OccurrenceStateValue.DONE).length,
      due: items.length - skipped,
      skipped,
    },
    upcoming: upcoming.slice(0, ROUTINE_UPCOMING_LIMIT),
    weekGoals,
  };
}
