import { Inject, NotFoundException } from '@nestjs/common';

import { GetTaskHistoryInput, GetTaskHistorySchema } from '@routine/application/dto/History';
import { attachFloating } from '@routine/application/service/FloatingTasks';
import { isOwnerArchived, withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  GOAL_CHART_DAYS,
  HistoryAction,
  HistoryDayKind,
  HistoryOffScheduleReason,
  HistoryPeriod,
  OccurrenceStateValue,
  RoutineFrequencyKind,
  RoutineMarkStatus,
  RoutineScheduleMode,
} from '@routine/domain/enum';
import { IRoutineMarkRepository, IRoutineSwapRepository } from '@routine/domain/repository';
import { addDays, daysBetween, monthBounds } from '@routine/domain/service/LocalDay';
import { hasOwner, ownerKey, ownerOn } from '@routine/domain/service/OccurrenceOwner';
import { occurrenceState } from '@routine/domain/service/OccurrenceState';
import { dueDatesBetween } from '@routine/domain/service/RoutineSchedule';
import { buildTaskStats, TaskStats } from '@routine/domain/service/TaskHistoryStats';
import {
  assertMonthInRange,
  historyWindow,
  HistoryWindow,
  monthRange,
  MonthRange,
} from '@routine/domain/service/TaskHistoryWindow';
import {
  dayActions,
  daysEarly,
  frozenClock,
  offScheduleMarks,
} from '@routine/domain/service/TaskOccurrenceOutcomes';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export interface HistoryDay {
  actions?: HistoryAction[];
  date: string;
  daysEarly?: number;
  // Spec 185: only for a task counting from the last time done; the days a DONE came after its due date (null when on time).
  daysLate?: null | number;
  kind: HistoryDayKind;
  mark: HistoryMark | null;
  ownerUserId: null | string;
  reason?: HistoryOffScheduleReason;
  state: OccurrenceStateValue;
}
export type HistoryMark = Pick<
  RoutineTaskMarkEntity,
  | 'doneById'
  | 'doneOn'
  | 'markedAt'
  | 'markedById'
  | 'note'
  | 'skipReason'
  | 'skipReasonKey'
  | 'status'
  | 'turnUserId'
>;
export interface TaskHistoryData {
  countFrom: string;
  days: HistoryDay[];
  // Spec 191: the due dates of the last 30 days and the skipped ones (personal INTERVAL + CALENDAR tasks; null otherwise).
  goalWindow: { dueDates: string[]; skippedDates: string[] } | null;
  month: string;
  period: HistoryPeriod;
  range: MonthRange;
  readOnly: boolean;
  routine: RoutineEntity;
  stats: null | TaskStats;
  task: RoutineTaskEntity;
  today: string;
  // Every user id whose name the API layer resolves.
  userIds: string[];
  window: HistoryWindow;
}

function lateDays(mark: null | RoutineTaskMarkEntity, dueDate: string): null | number {
  return mark !== null && mark.status === RoutineMarkStatus.DONE && mark.doneOn > dueDate
    ? daysBetween(dueDate, mark.doneOn)
    : null;
}
function stateOfMark(mark: RoutineTaskMarkEntity): OccurrenceStateValue {
  return mark.status === RoutineMarkStatus.DONE
    ? OccurrenceStateValue.DONE
    : OccurrenceStateValue.SKIPPED;
}
function toHistoryMark(mark: RoutineTaskMarkEntity): HistoryMark {
  return {
    doneById: mark.doneById,
    doneOn: mark.doneOn,
    markedAt: mark.markedAt,
    markedById: mark.markedById,
    note: mark.note,
    skipReason: mark.skipReason,
    skipReasonKey: mark.skipReasonKey,
    status: mark.status,
    turnUserId: mark.turnUserId,
  };
}

// Spec 182 FR 1-3, 18-20: the month calendar of one task, its numbers and what each day offers. At most four reads: the task with
// its routine, the marks of the 12 months, the overrides of the month (family tasks with an owner) and, in the API layer, the names.
export class GetTaskHistoryUseCase implements UseCaseWithParams<
  GetTaskHistoryInput,
  TaskHistoryData
> {
  constructor(
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  private daysOf(input: {
    bounds: { from: string; to: string };
    clock: GetTaskHistoryInput['clock'];
    marks: RoutineTaskMarkEntity[];
    overrides: Map<string, RoutineTurnOverride>;
    readOnly: boolean;
    task: RoutineTaskEntity;
    window: HistoryWindow;
  }): HistoryDay[] {
    const { bounds, clock, marks, overrides, readOnly, task, window } = input;
    const byDue = new Map(marks.map((mark) => [mark.dueDate, mark]));
    const weekly = task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK;
    const frozen = frozenClock(clock, window);
    const days: HistoryDay[] = [];
    const off = new Map(
      offScheduleMarks({ marks, task, window }).map((entry) => [entry.date, entry.reason]),
    );
    function entry(
      date: string,
      mark: null | RoutineTaskMarkEntity,
      state: OccurrenceStateValue,
    ): HistoryDay {
      const early = daysEarly(mark, date);

      return {
        actions: dayActions({ clock, date, mark, readOnly, state, task }),
        date,
        ...(early === undefined ? {} : { daysEarly: early }),
        ...(task.floating ? { daysLate: lateDays(mark, date) } : {}),
        kind: HistoryDayKind.DUE,
        mark: mark ? toHistoryMark(mark) : null,
        ownerUserId: mark?.turnUserId ?? ownerOn(task, task.rotation, overrides, date),
        state,
      };
    }

    if (weekly) {
      for (const mark of marks) {
        if (mark.dueDate >= bounds.from && mark.dueDate <= bounds.to && !off.has(mark.dueDate)) {
          days.push(entry(mark.dueDate, mark, stateOfMark(mark)));
        }
      }
    } else {
      const until = window.archivedOn === null ? bounds.to : minDay(bounds.to, window.countUntil);
      const from = bounds.from < window.countFrom ? window.countFrom : bounds.from;

      for (const date of dueDatesBetween(task, from, until)) {
        const mark = byDue.get(date) ?? null;

        days.push(entry(date, mark, occurrenceState({ clock: frozen, dueDate: date, mark, task })));
      }
    }

    for (const [date, reason] of off) {
      const mark = byDue.get(date);

      if (mark && date >= bounds.from && date <= bounds.to) {
        days.push({
          date,
          kind: HistoryDayKind.OFF_SCHEDULE,
          mark: toHistoryMark(mark),
          ownerUserId: mark.turnUserId,
          reason,
          state: stateOfMark(mark),
        });
      }
    }

    return days.sort((left, right) => left.date.localeCompare(right.date));
  }

  async execute(params: GetTaskHistoryInput): Promise<TaskHistoryData> {
    const input = validate(GetTaskHistorySchema, params);
    const { clock } = input;

    return withRoutineErrors(async () => {
      const found = await this.marks.findTaskForMark(input.taskId);

      if (!found || !hasOwnerAccess(input.accessibleOwners, found.routine)) {
        throw new NotFoundException();
      }

      const { routine, task } = found;
      const window = historyWindow({
        archivedAt: task.archivedAt,
        routineArchivedAt: routine.archivedAt,
        scheduleChangedOn: task.scheduleChangedOn,
        startDate: task.startDate,
        timeZone: input.timeZone,
        today: clock.today,
      });
      const range = monthRange({ countUntil: window.countUntil, startDate: task.startDate });
      const month = input.month ?? range.lastMonth;

      assertMonthInRange(month, range);

      const bounds = monthBounds(month);
      const readOnly =
        task.archivedAt !== null ||
        routine.archivedAt !== null ||
        isOwnerArchived(input.accessibleOwners, routine);
      const marks = await this.marks.findTaskMarks({
        floating: task.scheduleMode === RoutineScheduleMode.FROM_LAST_DONE,
        from: monthBounds(range.firstMonth).from,
        once: task.frequency.kind === RoutineFrequencyKind.ONCE,
        taskId: task.id,
        to: addDays(window.countUntil, 7),
      });
      // Spec 185: the open and projected dates of a task counting from the last time done come from its marks.
      const [scheduled] = attachFloating([task], marks);
      const overrides = await this.overridesOf(routine, task, bounds);
      const days = this.daysOf({
        bounds,
        clock,
        marks,
        overrides,
        readOnly,
        task: scheduled,
        window,
      });
      const period = input.period ?? HistoryPeriod.D30;
      const stats = buildTaskStats({
        clock,
        key: period,
        marks,
        task: scheduled,
        window,
        withDoers: routine.owner === OwnerType.FAMILY,
      });

      return {
        countFrom: window.countFrom,
        days,
        goalWindow: this.goalWindowOf({ marks, routine, task, window }),
        month,
        period,
        range,
        readOnly,
        routine,
        stats,
        task,
        today: clock.today,
        userIds: this.userIds(days, task, stats),
        window,
      };
    });
  }

  // Spec 191 FR 20: what the 30 day series needs besides the goal days: the due days and the skipped ones (already loaded marks).
  private goalWindowOf(input: {
    marks: RoutineTaskMarkEntity[];
    routine: RoutineEntity;
    task: RoutineTaskEntity;
    window: HistoryWindow;
  }): TaskHistoryData['goalWindow'] {
    const { marks, routine, task, window } = input;

    if (
      routine.owner !== OwnerType.USER ||
      task.frequency.kind !== RoutineFrequencyKind.INTERVAL ||
      task.scheduleMode !== RoutineScheduleMode.CALENDAR
    ) {
      return null;
    }

    const from = addDays(window.countUntil, -(GOAL_CHART_DAYS - 1));
    const start = from < window.countFrom ? window.countFrom : from;
    const skippedDates = marks
      .filter(
        (mark) =>
          mark.status === RoutineMarkStatus.SKIPPED &&
          mark.dueDate >= start &&
          mark.dueDate <= window.countUntil,
      )
      .map((mark) => mark.dueDate);

    return { dueDates: dueDatesBetween(task, start, window.countUntil), skippedDates };
  }

  private async overridesOf(
    routine: RoutineEntity,
    task: RoutineTaskEntity,
    bounds: { from: string; to: string },
  ): Promise<Map<string, RoutineTurnOverride>> {
    if (
      routine.owner !== OwnerType.FAMILY ||
      task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK ||
      !hasOwner(task, task.rotation)
    ) {
      return new Map();
    }

    const rows = await this.swaps.findOverridesForTask(task.id, bounds.from, bounds.to);

    return new Map(rows.map((row) => [ownerKey(row.taskId, row.dueDate), row]));
  }

  private userIds(days: HistoryDay[], task: RoutineTaskEntity, stats: null | TaskStats): string[] {
    const ids = new Set<string>(task.assigneeIds);

    for (const memberId of task.rotation?.memberIds ?? []) {
      ids.add(memberId);
    }

    for (const day of days) {
      for (const id of [
        day.ownerUserId,
        day.mark?.doneById,
        day.mark?.markedById,
        day.mark?.turnUserId,
      ]) {
        if (id) {
          ids.add(id);
        }
      }
    }

    for (const doer of stats?.doers ?? []) {
      if (doer.userId) {
        ids.add(doer.userId);
      }
    }

    return [...ids].sort();
  }
}

function minDay(left: string, right: string): string {
  return left < right ? left : right;
}
