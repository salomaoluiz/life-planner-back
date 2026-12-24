import { DayTask } from '@routine/domain/entity/DayTask';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import { MissedBy, OccurrenceStateValue } from '@routine/domain/enum';
import {
  byDueDate,
  byOrder,
  listOpenPast,
  myOverdueCount,
  OccurrenceData,
} from '@routine/domain/service/DayOccurrences';
import { LocalClock } from '@routine/domain/service/LocalDay';
import { missedDay } from '@routine/domain/service/MissedRule';
import { buildAlerts, closedOccurrences, MissedAlert } from '@routine/domain/service/MissedStreak';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// `listOpenPast` and `myOverdueCount` live next to `buildOccurrence` (the day read uses them too); this is their public home.
export { listOpenPast, myOverdueCount };

export type OverdueAlert = { routineId: string; taskId: string; taskName: string } & MissedAlert;
export interface OverdueCounts {
  byUser: Record<string, number>;
  missed: number;
  // The badge rule (FR 22): the viewer's own overdue plus personal routines.
  mine: number;
  total: number;
  unassigned: number;
}
export type OverdueEntry = {
  // The person the item is listed under: the viewer for a personal routine, a current member, or null ("No fixed owner").
  groupUserId: null | string;
  missedBy: MissedBy | null;
} & OccurrenceData;
export interface OverdueResult {
  alerts: OverdueAlert[];
  counts: OverdueCounts;
  missed: OverdueEntry[];
  overdue: OverdueEntry[];
}

function groupOf(
  item: OccurrenceData,
  viewerId: string,
  memberIds: ReadonlySet<string>,
): null | string {
  if (item.task.routine.ownerType === OwnerType.USER) {
    return viewerId;
  }

  const owner = item.ownerUserId;

  return owner !== null && (owner === viewerId || memberIds.has(owner)) ? owner : null;
}

// Group order: the viewer, then the members by id (the service re-orders them by name), then "No fixed owner".
function groupRank(group: null | string, viewerId: string): string {
  if (group === viewerId) {
    return '0';
  }

  return group === null ? '2' : `1-${group}`;
}

// Spec 179 FR 8-11, 17-22: what is overdue, what is missed, the counts and the turn alerts, from the tasks, marks and overrides.
export function buildOverdue(input: {
  archivedOwnerIds?: ReadonlySet<string>;
  clock: LocalClock;
  marks: RoutineTaskMarkEntity[];
  memberIds: ReadonlySet<string>;
  // The current accepted members of each family, by family id (alerts never reach a member of another family).
  memberIdsByFamily: ReadonlyMap<string, ReadonlySet<string>>;
  now: Date;
  overrides: ReadonlyMap<string, RoutineTurnOverride>;
  tasks: DayTask[];
  viewerId: string;
}): OverdueResult {
  const { clock, marks, memberIds, now, overrides, tasks, viewerId } = input;
  const open = listOpenPast({ clock, marks, now, overrides, tasks, viewerId });
  const entries: OverdueEntry[] = open.map((item) => ({
    ...item,
    groupUserId: groupOf(item, viewerId, memberIds),
    missedBy: missedDay(item.task, item.dueDate)?.by ?? null,
  }));
  const overdue = entries
    .filter((item) => item.state === OccurrenceStateValue.OVERDUE)
    .sort(
      (a, b) =>
        groupRank(a.groupUserId, viewerId).localeCompare(groupRank(b.groupUserId, viewerId)) ||
        byDueDate(a, b),
    );
  const missed = entries
    .filter((item) => item.state === OccurrenceStateValue.MISSED)
    .sort((a, b) => b.dueDate.localeCompare(a.dueDate) || byOrder(a, b));
  const byUser: Record<string, number> = {};
  let unassigned = 0;

  for (const item of overdue) {
    if (item.groupUserId === null) {
      unassigned += 1;
    } else if (item.task.routine.ownerType === OwnerType.FAMILY) {
      byUser[item.groupUserId] = (byUser[item.groupUserId] ?? 0) + 1;
    }
  }

  return {
    alerts: buildTaskAlerts({ ...input, archivedOwnerIds: input.archivedOwnerIds ?? new Set() }),
    counts: {
      byUser,
      mine: myOverdueCount(overdue, viewerId),
      missed: missed.length,
      total: overdue.length,
      unassigned,
    },
    missed,
    overdue,
  };
}

// Spec 179 FR 17-21: the turn alerts of the family tasks (shared by the Overdue and the week reads).
export function buildTaskAlerts(input: {
  archivedOwnerIds: ReadonlySet<string>;
  clock: LocalClock;
  marks: RoutineTaskMarkEntity[];
  memberIdsByFamily: ReadonlyMap<string, ReadonlySet<string>>;
  overrides: ReadonlyMap<string, RoutineTurnOverride>;
  tasks: DayTask[];
}): OverdueAlert[] {
  const { archivedOwnerIds, clock, marks, memberIdsByFamily, overrides, tasks } = input;
  const result: OverdueAlert[] = [];

  for (const task of tasks) {
    const familyId = task.routine.ownerId;

    if (task.routine.ownerType !== OwnerType.FAMILY || archivedOwnerIds.has(familyId)) {
      continue;
    }

    const closed = closedOccurrences({
      clock,
      marks: marks.filter((mark) => mark.taskId === task.id),
      overrides,
      task,
      today: clock.today,
    });

    for (const alert of buildAlerts({
      closed,
      memberIds: memberIdsByFamily.get(familyId) ?? new Set<string>(),
      taskId: task.id,
    })) {
      result.push({ ...alert, routineId: task.routine.id, taskId: task.id, taskName: task.name });
    }
  }

  return result;
}
