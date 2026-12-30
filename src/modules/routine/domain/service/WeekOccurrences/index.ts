import { DayTask } from '@routine/domain/entity/DayTask';
import { RoutineSwapRequestEntity } from '@routine/domain/entity/RoutineSwapRequestEntity';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  RoutineAssignmentMode,
  RoutineFrequencyKind,
  RoutineMarkStatus,
  RoutineWeekPersonKind,
} from '@routine/domain/enum';
import { buildOccurrence, byDueDate, OccurrenceData } from '@routine/domain/service/DayOccurrences';
import { LocalClock } from '@routine/domain/service/LocalDay';
import { computedOwnerOn } from '@routine/domain/service/OccurrenceOwner';
import { buildTaskAlerts, OverdueAlert } from '@routine/domain/service/OverdueList';
import { dueDatesBetween, weekTarget } from '@routine/domain/service/RoutineSchedule';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface WeekGoal {
  done: number;
  // Spec 179: `target - done` (never below 0) once the week ended (the viewer's today is after its Sunday), else null.
  missed: null | number;
  rowUserId: null | string;
  target: number;
  task: DayTask;
}
export interface WeekItem extends OccurrenceData {
  // The row of the grid: a person, or null for "No fixed owner".
  rowUserId: null | string;
}
export interface WeekPerson {
  kind: RoutineWeekPersonKind;
  userId: string;
}
export interface WeekResult {
  // Spec 179: the turn alerts, relative to today whatever week is viewed.
  alerts: OverdueAlert[];
  goals: WeekGoal[];
  items: WeekItem[];
  people: WeekPerson[];
  showUnassigned: boolean;
}

function isArchived(task: DayTask): boolean {
  return task.archivedAt !== null || task.routine.archived;
}
function keyOf(taskId: string, dueDate: string): string {
  return `${taskId}|${dueDate}`;
}

// Spec 178 FR 4: personal goes to the viewer; a family occurrence goes to its owner (the stored turn of a mark first), and to
// "No fixed owner" (null) when it has none or the owner is not a current member (a stored turn of a former member keeps the row).
function rowOf(input: {
  memberIds: ReadonlySet<string>;
  owner: null | string;
  stored: null | string;
  task: DayTask;
  viewerId: string;
}): null | string {
  const { memberIds, owner, stored, task, viewerId } = input;

  if (task.routine.ownerType !== OwnerType.FAMILY) {
    return viewerId;
  }

  if (stored !== null) {
    return stored;
  }

  return owner !== null && (owner === viewerId || memberIds.has(owner)) ? owner : null;
}

// Spec 178 FR 3: the viewer, the members by name, then the former members by name.
export function orderPeople(
  people: WeekPerson[],
  names: ReadonlyMap<string, string>,
): WeekPerson[] {
  function byName(a: WeekPerson, b: WeekPerson): number {
    return (
      (names.get(a.userId) ?? '').localeCompare(names.get(b.userId) ?? '') ||
      a.userId.localeCompare(b.userId)
    );
  }
  function ofKind(kind: RoutineWeekPersonKind): WeekPerson[] {
    return people.filter((person) => person.kind === kind).sort(byName);
  }

  return [
    ...ofKind(RoutineWeekPersonKind.VIEWER),
    ...ofKind(RoutineWeekPersonKind.MEMBER),
    ...ofKind(RoutineWeekPersonKind.FORMER_MEMBER),
  ];
}

// Spec 178 FR 1-11 (data part): the Monday-Sunday occurrences of the selected owners, who holds each one, and the goals of
// the "X times per week" tasks. States and owners come from the day read helpers, so both reads agree.
export function buildWeek(input: {
  // Spec 179: families that are archived produce no alert.
  archivedOwnerIds?: ReadonlySet<string>;
  clock: LocalClock;
  marks: RoutineTaskMarkEntity[];
  memberIds: ReadonlySet<string>;
  // Spec 179: the current members of each family (alerts never reach a member of another family); defaults to `memberIds`.
  memberIdsByFamily?: ReadonlyMap<string, ReadonlySet<string>>;
  now: Date;
  overrides: ReadonlyMap<string, RoutineTurnOverride>;
  requests: RoutineSwapRequestEntity[];
  showUnassigned: boolean;
  tasks: DayTask[];
  viewerId: string;
  week: { from: string; to: string };
}): WeekResult {
  const { clock, marks, memberIds, now, overrides, requests, showUnassigned, tasks, viewerId } =
    input;
  const { from, to } = input.week;
  const markByKey = new Map(marks.map((mark) => [keyOf(mark.taskId, mark.dueDate), mark]));
  const items: WeekItem[] = [];
  const goals: WeekGoal[] = [];

  function place(task: DayTask, dueDate: string, week: OccurrenceData['week']): void {
    const mark = markByKey.get(keyOf(task.id, dueDate)) ?? null;
    const occurrence = buildOccurrence({
      clock,
      dueDate,
      mark,
      now,
      overrides,
      requests,
      task,
      viewerId,
      week,
    });

    items.push({
      ...occurrence,
      rowUserId: rowOf({
        memberIds,
        owner: occurrence.ownerUserId,
        stored: mark?.turnUserId ?? null,
        task,
        viewerId,
      }),
    });
  }

  function placeWeekly(task: DayTask): void {
    const target = weekTarget(task) as number;
    const done = marks.filter(
      (mark) =>
        mark.taskId === task.id &&
        mark.status === RoutineMarkStatus.DONE &&
        mark.dueDate >= from &&
        mark.dueDate <= to,
    );

    for (const mark of done) {
      place(task, mark.dueDate, { done: done.length, target });
    }

    const active = task.startDate <= to && (task.endDate === null || task.endDate >= from);

    if (isArchived(task) || !active) {
      return;
    }

    const rotation = task.assignmentMode === RoutineAssignmentMode.ROTATION ? task.rotation : null;

    goals.push({
      done: done.length,
      missed: to < clock.today ? Math.max(0, target - done.length) : null,
      rowUserId: rowOf({
        memberIds,
        owner: computedOwnerOn(task, rotation, from),
        stored: null,
        task,
        viewerId,
      }),
      target,
      task,
    });
  }

  for (const task of tasks) {
    if (task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK) {
      placeWeekly(task);
      continue;
    }

    for (const dueDate of dueDatesBetween(task, from, to)) {
      // An archived task or routine only keeps what was marked.
      if (!isArchived(task) || markByKey.has(keyOf(task.id, dueDate))) {
        place(task, dueDate, null);
      }
    }
  }

  items.sort(byDueDate);
  goals.sort(
    (a, b) => a.task.name.localeCompare(b.task.name) || a.task.id.localeCompare(b.task.id),
  );

  const people: WeekPerson[] = [{ kind: RoutineWeekPersonKind.VIEWER, userId: viewerId }];
  const former = new Set<string>();

  for (const memberId of memberIds) {
    if (memberId !== viewerId) {
      people.push({ kind: RoutineWeekPersonKind.MEMBER, userId: memberId });
    }
  }

  for (const item of items) {
    const id = item.rowUserId;

    if (id !== null && id !== viewerId && !memberIds.has(id)) {
      former.add(id);
    }
  }

  for (const userId of former) {
    people.push({ kind: RoutineWeekPersonKind.FORMER_MEMBER, userId });
  }

  const alerts = buildTaskAlerts({
    archivedOwnerIds: input.archivedOwnerIds ?? new Set(),
    clock,
    marks,
    memberIdsByFamily:
      input.memberIdsByFamily ??
      new Map([...new Set(tasks.map((task) => task.routine.ownerId))].map((id) => [id, memberIds])),
    overrides,
    tasks,
  });

  return { alerts, goals, items, people, showUnassigned };
}
