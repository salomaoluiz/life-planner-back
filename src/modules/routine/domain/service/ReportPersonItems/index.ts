import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import {
  REPORT_PERSON_LIMIT,
  ReportFilter,
  ReportRelation,
  RoutineSkipReasonKey,
} from '@routine/domain/enum';
import { daysBetween } from '@routine/domain/service/LocalDay';
import { DoneEntry, ReportOutcome, ReportUnit } from '@routine/domain/service/ReportOccurrences';

export interface PersonItem {
  daysEarly: null | number;
  doneById: null | string;
  dueDate: string;
  ownerUserId: null | string;
  relation: ReportRelation;
  routineColor: string;
  routineIcon: string;
  routineId: string;
  routineName: string;
  skipReason: null | string;
  skipReasonKey: null | RoutineSkipReasonKey;
  state: ReportOutcome;
  taskId: string;
  taskName: string;
}
export interface PersonItemCounts {
  all: number;
  covered: number;
  missed: number;
  skipped: number;
}
export interface PersonItemRef {
  name: string;
  routineColor: string;
  routineIcon: string;
  routineId: string;
  routineName: string;
}
export interface PersonItemsResult {
  counts: PersonItemCounts;
  items: PersonItem[];
  truncated: boolean;
}

export function filterItems(items: PersonItem[], filter: ReportFilter): PersonItem[] {
  switch (filter) {
    case ReportFilter.COVERED:
      return items.filter(isCovered);
    case ReportFilter.MISSED:
      return items.filter((item) => item.state === 'MISSED');
    case ReportFilter.SKIPPED:
      return items.filter((item) => item.state === 'SKIPPED');
    default:
      return items;
  }
}

function isCovered(item: PersonItem): boolean {
  return (
    item.relation === ReportRelation.IN_PLACE_OF ||
    item.relation === ReportRelation.BY_OTHER_ON_TURN
  );
}

// Spec 183 FR 17-19: what one person did, skipped and missed in the period, and what was done on their turns by others. Another
// person's misses and skips, and the misses of nobody's turn, never appear. The counts are those of the full list.
export function personItems(input: {
  entries: DoneEntry[];
  filter?: ReportFilter;
  formerKeyOf: (userId: null | string) => string;
  marks: RoutineTaskMarkEntity[];
  person: { formerKey?: string; userId: null | string };
  taskRefs: ReadonlyMap<string, PersonItemRef>;
  units: ReportUnit[];
}): PersonItemsResult {
  const { formerKey, userId } = input.person;
  function doneBy(id: null | string): boolean {
    return formerKey === undefined
      ? id !== null && id === userId
      : input.formerKeyOf(id) === formerKey;
  }
  function owns(id: null | string): boolean {
    return id !== null && doneBy(id);
  }
  const markOf = new Map(input.marks.map((mark) => [`${mark.taskId}|${mark.dueDate}`, mark]));
  const items: PersonItem[] = [];

  function push(source: {
    date: string;
    doneById: null | string;
    outcome: ReportOutcome;
    ownerUserId: null | string;
    relation: ReportRelation;
    taskId: string;
    unitDaysEarly: null | number;
  }): void {
    const ref = input.taskRefs.get(source.taskId);

    if (!ref) {
      return;
    }

    const mark = markOf.get(`${source.taskId}|${source.date}`);
    const skipped = source.outcome === 'SKIPPED';

    items.push({
      daysEarly: source.outcome === 'DONE' ? source.unitDaysEarly : null,
      doneById: source.doneById,
      dueDate: source.date,
      ownerUserId: source.ownerUserId,
      relation: source.relation,
      routineColor: ref.routineColor,
      routineIcon: ref.routineIcon,
      routineId: ref.routineId,
      routineName: ref.routineName,
      skipReason: skipped ? (mark?.skipReason ?? null) : null,
      skipReasonKey: skipped ? (mark?.skipReasonKey ?? null) : null,
      state: source.outcome,
      taskId: source.taskId,
      taskName: ref.name,
    });
  }

  for (const unit of input.units) {
    if (unit.kind === 'WEEK') {
      // A week is a miss of its owner; its DONE marks are the entries below.
      if (unit.outcome === 'MISSED' && owns(unit.ownerUserId)) {
        push({
          date: unit.date,
          doneById: null,
          outcome: unit.outcome,
          ownerUserId: unit.ownerUserId,
          relation: ReportRelation.OWN,
          taskId: unit.taskId,
          unitDaysEarly: null,
        });
      }

      continue;
    }

    const relation = occurrenceRelation(unit, owns, doneBy);

    if (relation !== null) {
      push({
        date: unit.date,
        doneById: unit.doneById,
        outcome: unit.outcome,
        ownerUserId: unit.ownerUserId,
        relation,
        taskId: unit.taskId,
        unitDaysEarly: unit.daysEarly,
      });
    }
  }

  for (const entry of input.entries) {
    if (!entry.weekly) {
      continue;
    }

    const relation = doneRelation(entry.ownerUserId, entry.doneById, owns, doneBy);

    if (relation !== null) {
      const mark = markOf.get(`${entry.taskId}|${entry.markDate}`);
      const early =
        mark && mark.doneOn < mark.dueDate ? daysBetween(mark.doneOn, mark.dueDate) : null;

      push({
        date: entry.markDate,
        doneById: entry.doneById,
        outcome: 'DONE',
        ownerUserId: entry.ownerUserId,
        relation,
        taskId: entry.taskId,
        unitDaysEarly: early,
      });
    }
  }

  items.sort(
    (left, right) =>
      right.dueDate.localeCompare(left.dueDate) ||
      left.taskName.localeCompare(right.taskName) ||
      left.taskId.localeCompare(right.taskId),
  );

  const counts: PersonItemCounts = {
    all: items.length,
    covered: items.filter(isCovered).length,
    missed: items.filter((item) => item.state === 'MISSED').length,
    skipped: items.filter((item) => item.state === 'SKIPPED').length,
  };
  const shown = filterItems(items, input.filter ?? ReportFilter.ALL);

  return {
    counts,
    items: shown.slice(0, REPORT_PERSON_LIMIT),
    truncated: shown.length > REPORT_PERSON_LIMIT,
  };
}

function doneRelation(
  ownerUserId: null | string,
  doneById: null | string,
  owns: (id: null | string) => boolean,
  doneBy: (id: null | string) => boolean,
): null | ReportRelation {
  if (owns(ownerUserId)) {
    return doneBy(doneById) ? ReportRelation.OWN : ReportRelation.BY_OTHER_ON_TURN;
  }

  if (!doneBy(doneById)) {
    return null;
  }

  return ownerUserId === null ? ReportRelation.UNOWNED : ReportRelation.IN_PLACE_OF;
}
function occurrenceRelation(
  unit: ReportUnit,
  owns: (id: null | string) => boolean,
  doneBy: (id: null | string) => boolean,
): null | ReportRelation {
  if (unit.outcome === 'DONE') {
    return doneRelation(unit.ownerUserId, unit.doneById, owns, doneBy);
  }

  // A miss or a skip is only listed on the turn of its owner.
  return owns(unit.ownerUserId) ? ReportRelation.OWN : null;
}
