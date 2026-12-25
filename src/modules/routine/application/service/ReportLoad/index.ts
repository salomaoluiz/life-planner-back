import { attachFloating } from '@routine/application/service/FloatingTasks';
import { DayTask } from '@routine/domain/entity/DayTask';
import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { ReportMark } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import { MISSED_STREAK_LOOKBACK_DAYS } from '@routine/domain/enum';
import { IRoutineMarkRepository, IRoutineSwapRepository } from '@routine/domain/repository';
import { addDays, LocalClock, weekBounds } from '@routine/domain/service/LocalDay';
import { markScope } from '@routine/domain/service/MarkScope';
import { ownerKey } from '@routine/domain/service/OccurrenceOwner';
import { buildReportUnits, DoneEntry, ReportUnit } from '@routine/domain/service/ReportOccurrences';
import { belongsTo, ReportPeriod } from '@routine/domain/service/ReportPeriod';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface LoadedReport<M extends ReportMark> {
  entries: DoneEntry[];
  marks: M[];
  overrides: Map<string, RoutineTurnOverride>;
  previousUnits: ReportUnit[];
  tasks: DayTask[];
  units: ReportUnit[];
  unownedTasks: boolean;
}

// The reads both report routes share: the tasks (archived included), the marks from the Monday of the first day counted until a
// week past `countUntil`, and the overrides (widened to the 60 days of the alerts); then the pure units split by period.
// `readMarks` is the scalar read of the report or the full one of the person route.
export async function loadReport<M extends ReportMark>(input: {
  clock: LocalClock;
  marks: IRoutineMarkRepository;
  owners: OwnerAccess[];
  period: ReportPeriod;
  readMarks: (range: {
    floatingTaskIds: string[];
    from: string;
    taskIds: string[];
    to: string;
  }) => Promise<M[]>;
  swaps: IRoutineSwapRepository;
  timeZone: string;
  withPrevious: boolean;
}): Promise<LoadedReport<M>> {
  const { period } = input;
  const loadedTasks = await input.marks.findWeekTasks(input.owners);
  const first = input.withPrevious ? period.previous.start : period.start;
  const from = weekBounds(first).from;
  const to = addDays(period.countUntil, 7);
  const marks = await input.readMarks({
    floatingTaskIds: markScope(loadedTasks).floatingTaskIds,
    from,
    taskIds: loadedTasks.map((task) => task.id),
    to,
  });
  const tasks = attachFloating(loadedTasks, marks);
  const familyTaskIds = tasks
    .filter((task) => task.routine.ownerType === OwnerType.FAMILY)
    .map((task) => task.id);
  const overrideFrom = [from, addDays(period.countUntil, -MISSED_STREAK_LOOKBACK_DAYS)].sort()[0];
  const overrides = new Map<string, RoutineTurnOverride>(
    (familyTaskIds.length === 0
      ? []
      : await input.swaps.findOverridesBetween(familyTaskIds, overrideFrom, to)
    ).map((override) => [ownerKey(override.taskId, override.dueDate), override]),
  );
  const built = buildReportUnits({
    clock: input.clock,
    from: first,
    marks,
    overrides,
    tasks,
    timeZone: input.timeZone,
    until: period.countUntil,
  });

  return {
    entries: built.entries.filter((entry) => belongsTo(period, entry.date)),
    marks,
    overrides,
    previousUnits: input.withPrevious
      ? built.units.filter((unit) => belongsTo(period.previous, unit.date))
      : [],
    tasks,
    units: built.units.filter((unit) => belongsTo(period, unit.date)),
    unownedTasks: built.unownedTasks,
  };
}
