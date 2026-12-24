import { DayTask } from '@routine/domain/entity/DayTask';
import { ReportMark } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  MISSED_STREAK_THRESHOLD,
  REPORT_HIGHLIGHT_LIMIT,
  REPORT_STREAK_MIN,
  RoutineFrequencyKind,
} from '@routine/domain/enum';
import { addDays, LocalClock } from '@routine/domain/service/LocalDay';
import { closedOccurrences } from '@routine/domain/service/MissedStreak';
import { ReportUnit } from '@routine/domain/service/ReportOccurrences';
import { historyWindow } from '@routine/domain/service/TaskHistoryWindow';
import { countedOutcomes } from '@routine/domain/service/TaskOccurrenceOutcomes';
import { streakAndRecord, weekOutcomes } from '@routine/domain/service/TaskStreak';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface StreakHighlight {
  capped: boolean;
  length: number;
  name: string;
  routineId: string;
  taskId: string;
  unit: 'OCCURRENCE' | 'WEEK';
}
export interface MissedHighlight {
  missed: number;
  name: string;
  routineId: string;
  taskId: string;
}
export interface AlertRun {
  count: number;
  endedById: null | string;
  endedOn: null | string;
  endedState: 'DONE' | 'SKIPPED' | null;
  from: string;
  name: string;
  taskId: string;
  to: string;
  userId: string;
}

function byName<T extends { name: string; taskId: string }>(left: T, right: T): number {
  return left.name.localeCompare(right.name) || left.taskId.localeCompare(right.taskId);
}

// Spec 183 FR 12: the longest running streaks of the active tasks as they stood on `countUntil` (at least REPORT_STREAK_MIN, three
// at most). A past period reads the end of its last day, so a miss after it never breaks the streak.
export function topStreaks(input: {
  clock: LocalClock;
  countUntil: string;
  current: boolean;
  marks: ReportMark[];
  tasks: DayTask[];
  timeZone: string;
}): StreakHighlight[] {
  const { countUntil, current, timeZone } = input;
  const clock = current ? input.clock : { minutes: 1439, today: countUntil };
  const found: StreakHighlight[] = [];

  for (const task of input.tasks) {
    const weekly = task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK;

    if (
      task.archivedAt !== null ||
      task.routine.archived ||
      task.frequency.kind === RoutineFrequencyKind.ONCE
    ) {
      continue;
    }

    // A past week ends on `countUntil` itself: read it one day further so the week counts as ended.
    const window = historyWindow({
      archivedAt: null,
      routineArchivedAt: null,
      scheduleChangedOn: task.scheduleChangedOn,
      startDate: task.startDate,
      timeZone,
      today: weekly && !current ? addDays(countUntil, 1) : countUntil,
    });
    const marks = input.marks.filter((mark) => mark.taskId === task.id);
    const outcomes = weekly
      ? weekOutcomes({ marks, task, window })
      : countedOutcomes({ clock, marks, task, window });
    const { streak } = streakAndRecord({ outcomes, window });

    if (streak.current >= REPORT_STREAK_MIN) {
      found.push({
        capped: streak.capped,
        length: streak.current,
        name: task.name,
        routineId: task.routine.id,
        taskId: task.id,
        unit: weekly ? 'WEEK' : 'OCCURRENCE',
      });
    }
  }

  return found
    .sort((left, right) => right.length - left.length || byName(left, right))
    .slice(0, REPORT_HIGHLIGHT_LIMIT);
}
// Spec 183 FR 12: the tasks with the most missed times of the period.
export function mostMissed(
  units: ReportUnit[],
  tasks: ReadonlyMap<string, { name: string; routineId: string }>,
): MissedHighlight[] {
  const counts = new Map<string, number>();

  for (const unit of units) {
    if (unit.outcome === 'MISSED') {
      counts.set(unit.taskId, (counts.get(unit.taskId) ?? 0) + 1);
    }
  }

  const rows: MissedHighlight[] = [];

  for (const [taskId, missed] of counts) {
    const task = tasks.get(taskId);

    if (task) {
      rows.push({ missed, name: task.name, routineId: task.routineId, taskId });
    }
  }

  return rows
    .sort((left, right) => right.missed - left.missed || byName(left, right))
    .slice(0, REPORT_HIGHLIGHT_LIMIT);
}
// Spec 183 decision 4: the runs of MISSED_STREAK_THRESHOLD or more missed turns in a row of a current member that were open at some
// time of the period (open since the third miss until the next own turn that was not missed). Newest first, three at most.
export function alertRuns(input: {
  clock: LocalClock;
  countUntil: string;
  marks: ReportMark[];
  memberIds: ReadonlySet<string>;
  overrides: ReadonlyMap<string, RoutineTurnOverride>;
  periodStart: string;
  tasks: DayTask[];
}): AlertRun[] {
  const { clock, countUntil, marks, overrides, periodStart } = input;
  const runs: AlertRun[] = [];
  const doneBy = new Map(marks.map((mark) => [`${mark.taskId}|${mark.dueDate}`, mark.doneById]));

  for (const task of input.tasks) {
    if (task.routine.ownerType !== OwnerType.FAMILY) {
      continue;
    }

    const closed = closedOccurrences({
      clock,
      marks: marks.filter((mark) => mark.taskId === task.id),
      overrides,
      task,
      today: countUntil,
    });

    for (const userId of [...input.memberIds].sort()) {
      const own = closed
        .filter((item) => item.ownerUserId === userId)
        .sort((left, right) => left.dueDate.localeCompare(right.dueDate));
      let missed: string[] = [];

      const finish = (end: (typeof own)[number] | null): void => {
        if (missed.length >= MISSED_STREAK_THRESHOLD) {
          const openSince = missed[MISSED_STREAK_THRESHOLD - 1];
          const endedOn = end?.dueDate ?? null;

          if (openSince <= countUntil && (endedOn === null || endedOn >= periodStart)) {
            runs.push({
              count: missed.length,
              endedById:
                end?.outcome === 'DONE' ? (doneBy.get(`${task.id}|${end.dueDate}`) ?? null) : null,
              endedOn,
              endedState: end === null || end.outcome === 'MISSED' ? null : end.outcome,
              from: missed[0],
              name: task.name,
              taskId: task.id,
              to: missed[missed.length - 1],
              userId,
            });
          }
        }

        missed = [];
      };

      for (const item of own) {
        if (item.outcome === 'MISSED') {
          missed.push(item.dueDate);
        } else {
          finish(item);
        }
      }

      finish(null);
    }
  }

  return runs
    .sort(
      (left, right) =>
        right.to.localeCompare(left.to) ||
        left.name.localeCompare(right.name) ||
        left.userId.localeCompare(right.userId),
    )
    .slice(0, REPORT_HIGHLIGHT_LIMIT);
}
