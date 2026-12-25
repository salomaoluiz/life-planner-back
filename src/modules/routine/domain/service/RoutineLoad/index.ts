import { FloatingState } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import { ROUTINE_BALANCE_SUGGESTIONS, RoutineAssignmentMode } from '@routine/domain/enum';
import { addDays } from '@routine/domain/service/LocalDay';
import { ownerKey, ownerOn } from '@routine/domain/service/OccurrenceOwner';
import { turnOn } from '@routine/domain/service/RotationTurn';
import { dueDatesBetween, weekTarget } from '@routine/domain/service/RoutineSchedule';
import { RoutineRotation } from '@routine/domain/value-object/RoutineRotation';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';

// Spec 176: loads are computed on read (only the weights are stored); the week is Monday to Sunday.
export interface LoadTask {
  assigneeIds: string[];
  assignmentMode: RoutineAssignmentMode;
  endDate: null | string;
  // Spec 185: the state of a task counting from the last time done (its projected dates count inside the week).
  floating?: FloatingState;
  frequency: TaskFrequency;
  id: string;
  name: string;
  rotation: null | RoutineRotation;
  routineId: string;
  routineName: string;
  startDate: string;
  weight: number;
}
export interface MemberLoad {
  planned: number;
  tasks: MemberTaskLoad[];
}
export interface MemberTaskLoad {
  name: string;
  // Spec 177: these occurrences came from a per-date override (a swap or a direct change); never a move suggestion.
  occurrences: number;
  overridden?: boolean;
  points: number;
  routineId: string;
  routineName: string;
  taskId: string;
  via: 'ASSIGNEE' | 'ROTATION';
  weight: number;
}
export interface MoveSuggestion {
  fromUserId: string;
  occurrences: number;
  points: number;
  routineName: string;
  spreadAfter: number;
  spreadBefore: number;
  taskId: string;
  taskName: string;
  toUserId: string;
  weight: number;
}
export interface UnassignedLoad {
  planned: number;
  tasks: UnassignedTaskLoad[];
}
export interface UnassignedTaskLoad {
  assigneeIds: string[];
  name: string;
  occurrences: number;
  points: number;
  routineName: string;
  taskId: string;
  weight: number;
}
export type WeekPhase = 'CURRENT' | 'FUTURE' | 'PAST';
export interface WeekRange {
  from: string;
  to: string;
}

const MIN_TOLERANCE = 2;
const TOLERANCE_RATIO = 0.2;

function credit(
  members: Map<string, MemberLoad>,
  entry: {
    occurrences: number;
    overridden?: boolean;
    task: LoadTask;
    userId: string;
    via: 'ASSIGNEE' | 'ROTATION';
  },
): void {
  const { occurrences, overridden, task, userId, via } = entry;
  const load = members.get(userId);

  if (load === undefined || occurrences <= 0) {
    return;
  }

  const points = task.weight * occurrences;

  load.planned += points;
  load.tasks.push({
    name: task.name,
    ...(overridden ? { overridden } : {}),
    occurrences,
    points,
    routineId: task.routineId,
    routineName: task.routineName,
    taskId: task.id,
    via,
    weight: task.weight,
  });
}
// A task with no due dates (TIMES_PER_WEEK) counts when its window overlaps the week.
function overlapsWeek(task: LoadTask, week: WeekRange): boolean {
  return task.startDate <= week.to && (task.endDate === null || task.endDate >= week.from);
}
function spreadOf(values: number[]): number {
  return values.length === 0 ? 0 : Math.max(...values) - Math.min(...values);
}

// `{ planned, mean, spread, tolerance }`: balanced when the spread is within max(2, 20% of the mean); fewer than 2 members are always balanced.
export function balance(planned: number[]): {
  balanced: boolean;
  mean: number;
  spread: number;
  tolerance: number;
} {
  const mean =
    planned.length === 0 ? 0 : planned.reduce((sum, value) => sum + value, 0) / planned.length;
  const tolerance = Math.max(MIN_TOLERANCE, TOLERANCE_RATIO * mean);

  if (planned.length < 2) {
    return { balanced: true, mean, spread: 0, tolerance };
  }

  const spread = spreadOf(planned);

  return { balanced: spread <= tolerance, mean, spread, tolerance };
}
// The done points per member: weight x marks of the rows credited to a member (null and non-member doers are dropped).
export function doneLoads(
  rows: { doneById: null | string; marks: number; weight: number }[],
  memberIds: string[],
): Map<string, number> {
  const done = new Map(memberIds.map((id) => [id, 0]));

  for (const row of rows) {
    if (row.doneById !== null && done.has(row.doneById)) {
      done.set(row.doneById, (done.get(row.doneById) ?? 0) + row.weight * row.marks);
    }
  }

  return done;
}
// Occurrences per member of a task in the week: the whole target to the week's turn (TIMES_PER_WEEK) or one per due date to its turn.
function rotationShares(
  task: LoadTask,
  rotation: RoutineRotation,
  week: WeekRange,
  overrides: ReadonlyMap<string, RoutineTurnOverride>,
): Map<string, number> {
  const shares = new Map<string, number>();
  const target = weekTarget(task);

  if (target !== null) {
    if (overlapsWeek(task, week)) {
      const day = task.startDate > week.from ? task.startDate : week.from;
      const user = turnOn(task, rotation, day);

      if (user !== null) {
        shares.set(user, target);
      }
    }

    return shares;
  }

  for (const date of dueDatesBetween(task, week.from, week.to)) {
    const user = ownerOn(task, rotation, overrides, date);

    if (user !== null) {
      shares.set(user, (shares.get(user) ?? 0) + 1);
    }
  }

  return shares;
}
// Spec 177: the due dates of a single-assignee task in the week split between the assignee and the override owners.
function assigneeShares(
  task: LoadTask,
  dates: string[],
  overrides: ReadonlyMap<string, RoutineTurnOverride>,
): { assignee: number; moved: Map<string, number> } {
  const moved = new Map<string, number>();
  let assignee = 0;

  for (const date of dates) {
    const override = overrides.get(ownerKey(task.id, date));

    if (override === undefined || override.userId === task.assigneeIds[0]) {
      assignee += 1;
    } else {
      moved.set(override.userId, (moved.get(override.userId) ?? 0) + 1);
    }
  }

  return { assignee, moved };
}
// The due dates of the task in the week; null for a TIMES_PER_WEEK task (no fixed date, its target counts once).
function weekDates(task: LoadTask, week: WeekRange): null | string[] {
  return weekTarget(task) === null ? dueDatesBetween(task, week.from, week.to) : null;
}
// How many times the task is due in the week.
function weekOccurrences(task: LoadTask, week: WeekRange, dates: null | string[]): number {
  if (dates !== null) {
    return dates.length;
  }

  return overlapsWeek(task, week) ? (weekTarget(task) as number) : 0;
}

// The planned load of every member (all present, zero when empty) plus the tasks nobody owns alone.
export function loadsForWeek(input: {
  memberIds: string[];
  // Spec 177 FR 24: the per-date overrides of the week (key `ownerKey`); an occurrence follows its override.
  overrides?: ReadonlyMap<string, RoutineTurnOverride>;
  tasks: LoadTask[];
  week: WeekRange;
}): {
  members: Map<string, MemberLoad>;
  unassigned: UnassignedLoad;
} {
  const { memberIds, tasks, week } = input;
  const overrides = input.overrides ?? new Map<string, RoutineTurnOverride>();
  const members = new Map<string, MemberLoad>(
    memberIds.map((id) => [id, { planned: 0, tasks: [] }]),
  );
  const unassigned: UnassignedLoad = { planned: 0, tasks: [] };

  for (const task of tasks) {
    if (task.assignmentMode === RoutineAssignmentMode.ROTATION && task.rotation !== null) {
      for (const [userId, occurrences] of rotationShares(task, task.rotation, week, overrides)) {
        credit(members, { occurrences, task, userId, via: 'ROTATION' });
      }

      continue;
    }

    const dates = weekDates(task, week);
    const occurrences = weekOccurrences(task, week, dates);

    if (occurrences === 0) {
      continue;
    }

    const [owner] = task.assigneeIds;

    if (task.assigneeIds.length === 1 && members.has(owner)) {
      const shares =
        dates === null
          ? { assignee: occurrences, moved: new Map<string, number>() }
          : assigneeShares(task, dates, overrides);

      credit(members, { occurrences: shares.assignee, task, userId: owner, via: 'ASSIGNEE' });

      // An override to somebody who is not a member of the family is dropped.
      for (const [userId, moved] of shares.moved) {
        credit(members, { occurrences: moved, overridden: true, task, userId, via: 'ASSIGNEE' });
      }

      continue;
    }

    const points = task.weight * occurrences;

    unassigned.planned += points;
    unassigned.tasks.push({
      assigneeIds: task.assigneeIds,
      name: task.name,
      occurrences,
      points,
      routineName: task.routineName,
      taskId: task.id,
      weight: task.weight,
    });
  }

  return { members, unassigned };
}
// The target that leaves the lowest spread after the move; ties go to the lower planned load, then the list order.
function bestTarget(
  planned: number[],
  fromIndex: number,
  points: number,
): { index: number; spread: number } | null {
  let best: { index: number; spread: number } | null = null;

  for (let toIndex = 0; toIndex < planned.length; toIndex += 1) {
    if (toIndex === fromIndex) {
      continue;
    }

    const after = planned.map((value, index) => {
      if (index === fromIndex) {
        return value - points;
      }

      return index === toIndex ? value + points : value;
    });
    const spread = spreadOf(after);

    if (
      best === null ||
      spread < best.spread ||
      (spread === best.spread && planned[toIndex] < planned[best.index])
    ) {
      best = { index: toIndex, spread };
    }
  }

  return best;
}
// Up to `limit` moves of a single-assignee task to a lighter member that shrink the spread (best target per task).
export function suggestMoves(input: {
  limit?: number;
  loads: Map<string, MemberLoad>;
  memberIds: string[];
  tasks: LoadTask[];
  week: WeekRange;
}): MoveSuggestion[] {
  const { limit = ROUTINE_BALANCE_SUGGESTIONS, loads, memberIds } = input;
  const planned = memberIds.map((id) => loads.get(id)?.planned ?? 0);

  if (memberIds.length < 2 || balance(planned).balanced) {
    return [];
  }

  const spreadBefore = spreadOf(planned);
  const moves: MoveSuggestion[] = [];

  memberIds.forEach((fromUserId, fromIndex) => {
    for (const entry of loads.get(fromUserId)?.tasks ?? []) {
      if (entry.via !== 'ASSIGNEE' || entry.overridden) {
        continue;
      }

      const target = bestTarget(planned, fromIndex, entry.points);

      if (target !== null && target.spread < spreadBefore) {
        moves.push({
          fromUserId,
          occurrences: entry.occurrences,
          points: entry.points,
          routineName: entry.routineName,
          spreadAfter: target.spread,
          spreadBefore,
          taskId: entry.taskId,
          taskName: entry.name,
          toUserId: memberIds[target.index],
          weight: entry.weight,
        });
      }
    }
  });

  return moves
    .sort(
      (a, b) =>
        a.spreadAfter - b.spreadAfter ||
        b.weight - a.weight ||
        a.taskName.localeCompare(b.taskName),
    )
    .slice(0, limit);
}
export function weekPhase(week: WeekRange, today: string): WeekPhase {
  if (week.to < today) {
    return 'PAST';
  }

  return week.from > today ? 'FUTURE' : 'CURRENT';
}
export function weekRangeOf(monday: string): WeekRange {
  return { from: monday, to: addDays(monday, 6) };
}
