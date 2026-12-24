import { OccurrenceStateValue, RoutineDayPeriod, RoutineTimeKind } from '@routine/domain/enum';
import { nameKey } from '@routine/domain/service/RoutineRules';
import { TaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';

// Spec 181 FR 6 and decision 9: the order of the pending rows and of the week goals on the Home card. It is NOT `byOrder` of the
// day read (that one has no overdue-first and sorts by the routine name between the time and the task name).
export interface HomePendingSortable {
  state: OccurrenceStateValue;
  task: { id: string; name: string; time: TaskTimeOfDay };
}
export interface HomeWeekGoalSortable {
  task: { id: string; name: string };
  week: { done: number; target: number };
}

const PERIOD_RANK: Record<RoutineDayPeriod, number> = {
  [RoutineDayPeriod.AFTERNOON]: 1,
  [RoutineDayPeriod.EVENING]: 2,
  [RoutineDayPeriod.MORNING]: 0,
};

// OVERDUE first; then EXACT by `HH:mm`, PERIOD morning to evening, ANY last; then the name and the id.
export function comparePending(a: HomePendingSortable, b: HomePendingSortable): number {
  return (
    overdueRank(a) - overdueRank(b) ||
    timeKey(a.task.time).localeCompare(timeKey(b.task.time)) ||
    nameKey(a.task.name).localeCompare(nameKey(b.task.name)) ||
    a.task.id.localeCompare(b.task.id)
  );
}
// The goal furthest from its target first (`done / target` ascending, compared without dividing), then the name and the id.
export function compareWeekGoals(a: HomeWeekGoalSortable, b: HomeWeekGoalSortable): number {
  return (
    a.week.done * b.week.target - b.week.done * a.week.target ||
    nameKey(a.task.name).localeCompare(nameKey(b.task.name)) ||
    a.task.id.localeCompare(b.task.id)
  );
}

function overdueRank(item: HomePendingSortable): number {
  return item.state === OccurrenceStateValue.OVERDUE ? 0 : 1;
}
function timeKey(time: TaskTimeOfDay): string {
  if (time.kind === RoutineTimeKind.EXACT) {
    return `0-${time.time}`;
  }

  return time.kind === RoutineTimeKind.PERIOD ? `1-${PERIOD_RANK[time.period]}` : '2';
}
