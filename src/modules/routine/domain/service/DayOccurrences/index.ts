import { DayTask } from '@routine/domain/entity/DayTask';
import { RoutineSwapRequestEntity } from '@routine/domain/entity/RoutineSwapRequestEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  OccurrenceStateValue,
  ROUTINE_DAY_PREVIOUS_LIMIT,
  ROUTINE_MARK_WINDOW_DAYS,
  ROUTINE_UPCOMING_LIMIT,
  RoutineAssignmentMode,
  RoutineDayPeriod,
  RoutineFrequencyKind,
  RoutineMarkStatus,
  RoutineRotationUnit,
  RoutineSwapKind,
  RoutineSwapStatus,
  RoutineTimeKind,
  SWAP_FEEDBACK_HOURS,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { addDays, LocalClock, weekBounds } from '@routine/domain/service/LocalDay';
import { isMaintenance } from '@routine/domain/service/MaintenanceRule';
import { missedDay } from '@routine/domain/service/MissedRule';
import { ownerKey, ownerOn } from '@routine/domain/service/OccurrenceOwner';
import { occurrenceState } from '@routine/domain/service/OccurrenceState';
import { nextAfter } from '@routine/domain/service/RotationTurn';
import { nameKey } from '@routine/domain/service/RoutineRules';
import {
  dueDatesBetween,
  isDueOn,
  openDateOf,
  weekTarget,
} from '@routine/domain/service/RoutineSchedule';
import { effectiveStatus } from '@routine/domain/service/SwapExpiry';
import { assertRequestable } from '@routine/domain/service/SwapRules';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface DayResult {
  items: OccurrenceData[];
  // Spec 179: only OVERDUE past occurrences, oldest first, at most ROUTINE_DAY_PREVIOUS_LIMIT; `previousTotal` is the count
  // before the cap.
  previous: OccurrenceData[];
  previousTotal: number;
  // Spec 185: `maintenanceOverdue` = tasks flagged as maintenance with an OVERDUE unmarked occurrence in the loaded data.
  summary: {
    done: number;
    due: number;
    maintenanceOverdue: number;
    myOverdue: number;
    skipped: number;
  };
  upcoming: OccurrenceData[];
  weekGoals: OccurrenceData[];
}
export interface OccurrenceData {
  // Spec 177: the viewer can ask someone to take it (FR 2), without a time zone check beyond the user's clock.
  canRequest: boolean;
  dueDate: string;
  mark: null | RoutineTaskMarkEntity;
  // Spec 179: the day the unmarked INTERVAL occurrence becomes missed (the client flips at midnight with it); null otherwise.
  missedOn: null | string;
  // Spec 177 FR 1: the stored turn of a mark first, else the override, the rotation turn or the single assignee.
  ownerUserId: null | string;
  // Spec 177 FR 4: the per-date override, when there is one.
  override: null | RoutineTurnOverride;
  // Spec 177: the viewer's outgoing request on this occurrence (main side), OPEN or resolved in the last 24 h.
  request: null | RoutineSwapRequestEntity;
  // Spec 175: the next due day and its person, only for a rotation by occurrence.
  rotationNext: { date: string; userId: string } | null;
  state: OccurrenceStateValue;
  task: DayTask;
  // Spec 175: the person whose turn it is (the stored one when marked); null without a rotation. Spec 177: after overrides,
  // and filled for a single assignee only when the occurrence has an override.
  turnUserId: null | string;
  week: { done: number; target: number } | null;
}

const PERIOD_RANK: Record<RoutineDayPeriod, number> = {
  [RoutineDayPeriod.AFTERNOON]: 1,
  [RoutineDayPeriod.EVENING]: 2,
  [RoutineDayPeriod.MORNING]: 0,
};

export function byDueDate(a: OccurrenceData, b: OccurrenceData): number {
  return a.dueDate.localeCompare(b.dueDate) || byOrder(a, b);
}
export function byOrder(a: OccurrenceData, b: OccurrenceData): number {
  return (
    sortKey(a.task).localeCompare(sortKey(b.task)) ||
    nameKey(a.task.routine.name).localeCompare(nameKey(b.task.routine.name)) ||
    nameKey(a.task.name).localeCompare(nameKey(b.task.name)) ||
    a.task.id.localeCompare(b.task.id)
  );
}
export function isActiveOn(task: DayTask, date: string): boolean {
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

// Spec 175 FR 11-12 and spec 177 FR 1, 5: a marked occurrence keeps the stored turn, an unmarked one gets the owner of its date
// (override, rotation turn, single assignee).
export function ownerFields(
  task: DayTask | RoutineTaskEntity,
  dueDate: string,
  mark: null | RoutineTaskMarkEntity,
  overrides: ReadonlyMap<string, RoutineTurnOverride> = new Map(),
): Pick<OccurrenceData, 'override' | 'ownerUserId' | 'rotationNext' | 'turnUserId'> {
  const rotation = task.assignmentMode === RoutineAssignmentMode.ROTATION ? task.rotation : null;
  const weekly = task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK;
  const override = weekly ? null : (overrides.get(ownerKey(task.id, dueDate)) ?? null);
  const owner = ownerOn(task, rotation, overrides, dueDate);
  const turn = rotation !== null || override !== null ? owner : null;

  return {
    override,
    ownerUserId: mark?.turnUserId ?? owner,
    rotationNext:
      rotation !== null && rotation.unit === RoutineRotationUnit.OCCURRENCE
        ? nextWithOverride(task, rotation, dueDate, overrides)
        : null,
    turnUserId: mark ? mark.turnUserId : turn,
  };
}

function nextWithOverride(
  task: DayTask | RoutineTaskEntity,
  rotation: NonNullable<RoutineTaskEntity['rotation']>,
  dueDate: string,
  overrides: ReadonlyMap<string, RoutineTurnOverride>,
): OccurrenceData['rotationNext'] {
  const next = nextAfter(task, rotation, dueDate);

  if (next === null) {
    return null;
  }

  return {
    date: next.date,
    userId: overrides.get(ownerKey(task.id, next.date))?.userId ?? next.userId,
  };
}
// The request the viewer sent on this occurrence: the OPEN one, else the latest resolved in the last 24 h (ACCEPTED or REFUSED).
export function viewerRequest(
  requests: RoutineSwapRequestEntity[],
  input: { dueDate: string; now: Date; taskId: string; viewerId: null | string },
): null | RoutineSwapRequestEntity {
  const { dueDate, now, taskId, viewerId } = input;
  const since = now.getTime() - SWAP_FEEDBACK_HOURS * 3_600_000;
  const mine = requests.filter(
    (request) =>
      viewerId !== null &&
      request.requesterId === viewerId &&
      request.taskId === taskId &&
      request.dueDate === dueDate,
  );
  const open = mine.find((request) => effectiveStatus(request, now) === RoutineSwapStatus.OPEN);

  if (open) {
    return open;
  }

  return (
    mine
      .filter(
        (request) =>
          (request.status === RoutineSwapStatus.ACCEPTED ||
            request.status === RoutineSwapStatus.REFUSED) &&
          request.resolvedAt !== null &&
          request.resolvedAt.getTime() >= since,
      )
      .sort((a, b) => (b.resolvedAt as Date).getTime() - (a.resolvedAt as Date).getTime())[0] ??
    null
  );
}
// True when an OPEN request already holds the occurrence, as the main or the swap side.
export function inOpenRequest(
  requests: RoutineSwapRequestEntity[],
  taskId: string,
  dueDate: string,
  now: Date,
): boolean {
  return requests.some(
    (request) =>
      effectiveStatus(request, now) === RoutineSwapStatus.OPEN &&
      ((request.taskId === taskId && request.dueDate === dueDate) ||
        (request.kind === RoutineSwapKind.SWAP &&
          request.swapTaskId === taskId &&
          request.swapDueDate === dueDate)),
  );
}
// Spec 177 FR 2 as a boolean for the viewer (the same rules that `assertRequestable` throws for).
export function requestable(input: {
  dueDate: string;
  mark: null | RoutineTaskMarkEntity;
  open: boolean;
  owner: null | string;
  routineIsFamily: boolean;
  state: OccurrenceStateValue;
  task: RoutineTaskEntity;
  today: string;
  viewerId: null | string;
}): boolean {
  const { dueDate, mark, open, owner, routineIsFamily, state, task, today, viewerId } = input;

  if (viewerId === null) {
    return false;
  }

  try {
    assertRequestable({
      dueDate,
      marked: mark !== null,
      openRequestOnOccurrence: open,
      owner,
      requesterId: viewerId,
      rotation: task.assignmentMode === RoutineAssignmentMode.ROTATION ? task.rotation : null,
      routineIsFamily,
      state,
      task,
      today,
    });

    return true;
  } catch (error) {
    if (error instanceof RoutineError) {
      return false;
    }

    throw error;
  }
}

// Spec 178: one occurrence (state, owner, request data) for a task on a date, shared by the day and the week reads.
export function buildOccurrence(input: {
  clock: LocalClock;
  dueDate: string;
  mark: null | RoutineTaskMarkEntity;
  now: Date;
  overrides: ReadonlyMap<string, RoutineTurnOverride>;
  requests: RoutineSwapRequestEntity[];
  task: DayTask;
  viewerId: null | string;
  week?: OccurrenceData['week'];
}): OccurrenceData {
  const { clock, dueDate, mark, now, overrides, requests, task, viewerId } = input;
  const week = input.week ?? null;
  const today = clock.today;
  // TIMES_PER_WEEK has no fixed day: unmarked, it is only late on its own day.
  const floating = week !== null && !mark && dueDate !== today;
  const state = floating
    ? OccurrenceStateValue.PENDING
    : occurrenceState({ clock, dueDate, mark, task });
  const fields = ownerFields(task, dueDate, mark, overrides);

  return {
    canRequest: requestable({
      dueDate,
      mark,
      open: inOpenRequest(requests, task.id, dueDate, now),
      owner: fields.ownerUserId,
      routineIsFamily: task.routine.ownerType === OwnerType.FAMILY,
      state,
      task,
      today,
      viewerId,
    }),
    dueDate,
    mark,
    missedOn: mark ? null : (missedDay(task, dueDate)?.day ?? null),
    request: viewerRequest(requests, { dueDate, now, taskId: task.id, viewerId }),
    state,
    task,
    week,
    ...fields,
  };
}

// Spec 179 FR 22: the viewer's own overdue: OVERDUE occurrences they own or that belong to a personal routine. Spec 181: with
// `before` only the occurrences due before that day count (the Home line is "from earlier days"; today's late ones are rows).
export function myOverdueCount(
  items: OccurrenceData[],
  viewerId: null | string,
  before?: string,
): number {
  if (viewerId === null) {
    return 0;
  }

  return items.filter(
    (item) =>
      item.state === OccurrenceStateValue.OVERDUE &&
      (before === undefined || item.dueDate < before) &&
      (item.task.routine.ownerType === OwnerType.USER || item.ownerUserId === viewerId),
  ).length;
}

// Spec 185 FR 19: the tasks flagged as maintenance (stored choice or default) that have an OVERDUE unmarked occurrence; a task
// counts once however many dates are late.
export function maintenanceOverdueCount(items: OccurrenceData[]): number {
  return new Set(
    items
      .filter(
        (item) => item.state === OccurrenceStateValue.OVERDUE && isMaintenance(item.task).value,
      )
      .map((item) => item.task.id),
  ).size;
}

function openPast(task: DayTask, today: string): string[] {
  const open = openDateOf(task);

  return open !== null && open <= today ? [open] : [];
}
// Spec 179: the unmarked INTERVAL and ONCE occurrences up to today that are OVERDUE (today's late ones included) or MISSED
// (dueDate >= today - 7), oldest first. TIMES_PER_WEEK has no fixed day and never shows here.
export function listOpenPast(input: {
  clock: LocalClock;
  marks: RoutineTaskMarkEntity[];
  now: Date;
  overrides: ReadonlyMap<string, RoutineTurnOverride>;
  tasks: DayTask[];
  viewerId: null | string;
}): OccurrenceData[] {
  const { clock, marks, now, overrides, tasks, viewerId } = input;
  const marked = new Set(marks.map((mark) => keyOf(mark.taskId, mark.dueDate)));
  const result: OccurrenceData[] = [];
  const windowStart = addDays(clock.today, -ROUTINE_MARK_WINDOW_DAYS);

  for (const task of tasks) {
    const kind = task.frequency.kind;

    if (kind === RoutineFrequencyKind.TIMES_PER_WEEK) {
      continue;
    }

    // Spec 185: a task counting from the last time done has ONE open occurrence, however old (no window, never missed).
    const from = kind === RoutineFrequencyKind.ONCE ? task.startDate : windowStart;
    const dates = task.floating
      ? openPast(task, clock.today)
      : dueDatesBetween(task, from, clock.today);

    for (const dueDate of dates) {
      if (marked.has(keyOf(task.id, dueDate))) {
        continue;
      }

      const item = buildOccurrence({
        clock,
        dueDate,
        mark: null,
        now,
        overrides,
        requests: [],
        task,
        viewerId,
      });

      if (
        item.state === OccurrenceStateValue.OVERDUE ||
        (item.state === OccurrenceStateValue.MISSED && dueDate >= windowStart)
      ) {
        result.push(item);
      }
    }
  }

  return result.sort(byDueDate);
}

// Spec 174 FR 8-12, 20-25 (data part): the occurrences of a day from the active tasks, the marks and the user's clock.
export function build(input: {
  clock: LocalClock;
  date: string;
  marks: RoutineTaskMarkEntity[];
  // Spec 177: the per-date overrides of the window (key `ownerKey`) and the requests the viewer can see.
  now?: Date;
  overrides?: ReadonlyMap<string, RoutineTurnOverride>;
  requests?: RoutineSwapRequestEntity[];
  tasks: DayTask[];
  viewerId?: null | string;
}): DayResult {
  const { clock, date, marks, tasks } = input;
  const now = input.now ?? new Date();
  const overrides = input.overrides ?? new Map<string, RoutineTurnOverride>();
  const requests = input.requests ?? [];
  const viewerId = input.viewerId ?? null;
  const today = clock.today;
  const isToday = date === today;
  const markByKey = new Map(marks.map((mark) => [keyOf(mark.taskId, mark.dueDate), mark]));
  const items: OccurrenceData[] = [];
  const upcoming: OccurrenceData[] = [];
  const weekGoals: OccurrenceData[] = [];

  function occurrence(
    task: DayTask,
    dueDate: string,
    week: OccurrenceData['week'] = null,
  ): OccurrenceData {
    return buildOccurrence({
      clock,
      dueDate,
      mark: markByKey.get(keyOf(task.id, dueDate)) ?? null,
      now,
      overrides,
      requests,
      task,
      viewerId,
      week,
    });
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
      canRequest: false,
      dueDate: done[0].dueDate,
      mark: done[0],
      missedOn: null,
      request: null,
      state: OccurrenceStateValue.DONE,
      task,
      week: counters,
      ...ownerFields(task, done[0].dueDate, done[0], overrides),
    });
  }

  // Spec 179: the open past (OVERDUE and MISSED) is built once; the day keeps the OVERDUE ones, MISSED show in the week and
  // the Overdue read. The count of the viewer covers today's late occurrences too and ignores the browsed date.
  const open = listOpenPast({ clock, marks, now, overrides, tasks, viewerId });
  const overduePast = open.filter(
    (item) => item.state === OccurrenceStateValue.OVERDUE && item.dueDate < today,
  );
  const previous = isToday ? overduePast.slice(0, ROUTINE_DAY_PREVIOUS_LIMIT) : [];

  items.sort(byOrder);
  upcoming.sort(byDueDate);
  weekGoals.sort(byOrder);

  const skipped = items.filter((item) => item.state === OccurrenceStateValue.SKIPPED).length;

  return {
    items,
    previous,
    previousTotal: overduePast.length,
    summary: {
      done: items.filter((item) => item.state === OccurrenceStateValue.DONE).length,
      due: items.length - skipped,
      maintenanceOverdue: maintenanceOverdueCount(open),
      myOverdue: myOverdueCount(open, viewerId),
      skipped,
    },
    upcoming: upcoming.slice(0, ROUTINE_UPCOMING_LIMIT),
    weekGoals,
  };
}
