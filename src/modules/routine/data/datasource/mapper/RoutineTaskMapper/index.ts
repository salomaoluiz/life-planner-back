import { Prisma } from '@db/client';
import { toGoal } from '@routine/data/datasource/mapper/RoutineGoalMapper';
import {
  ArchivedTaskRow,
  RoutineTaskRow,
} from '@routine/data/repository/datasource/IRoutineDatasource';
import { ArchivedTaskView, RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineLinkUnit, RoutineTaskStockLink } from '@routine/domain/entity/RoutineTaskStockLink';
import {
  RecurrenceUnit,
  RoutineAssignmentMode,
  RoutineDayPeriod,
  RoutineFrequencyKind,
  RoutineRotationUnit,
  RoutineScheduleMode,
  RoutineStockMode,
  RoutineTimeKind,
} from '@routine/domain/enum';
import { maskToWeekdays, weekdaysToMask } from '@routine/domain/service/RoutineRules';
import { RoutineRotation } from '@routine/domain/value-object/RoutineRotation';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';
import { TaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';

export function fromDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}
export function toDay(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}
// `@db.Time(0)` travels as a Date on 1970-01-01 (UTC).
type FrequencyColumns = Pick<
  RoutineTaskRow,
  'frequency_interval' | 'frequency_kind' | 'frequency_unit' | 'times_per_week' | 'weekdays'
>;

export function frequencyColumns(
  frequency: TaskFrequency,
): Pick<
  Prisma.RoutineTaskUncheckedCreateInput,
  'frequency_interval' | 'frequency_kind' | 'frequency_unit' | 'times_per_week' | 'weekdays'
> {
  switch (frequency.kind) {
    case RoutineFrequencyKind.INTERVAL:
      return {
        frequency_interval: frequency.interval,
        frequency_kind: frequency.kind,
        frequency_unit: frequency.unit,
        times_per_week: null,
        // Spec 185: a WEEK interval with no fixed days (FROM_LAST_DONE) stores NULL.
        weekdays:
          frequency.unit === RecurrenceUnit.WEEK && frequency.weekdays.length > 0
            ? weekdaysToMask(frequency.weekdays)
            : null,
      };
    case RoutineFrequencyKind.ONCE:
      return {
        frequency_interval: null,
        frequency_kind: frequency.kind,
        frequency_unit: null,
        times_per_week: null,
        weekdays: null,
      };
    case RoutineFrequencyKind.TIMES_PER_WEEK:
      return {
        frequency_interval: null,
        frequency_kind: frequency.kind,
        frequency_unit: null,
        times_per_week: frequency.timesPerWeek,
        weekdays: null,
      };
  }
}
export function fromTimeColumn(date: Date): string {
  return date.toISOString().slice(11, 16);
}
export function timeColumns(
  time: TaskTimeOfDay,
): Pick<Prisma.RoutineTaskUncheckedCreateInput, 'day_period' | 'time_kind' | 'time_of_day'> {
  switch (time.kind) {
    case RoutineTimeKind.ANY:
      return { day_period: null, time_kind: time.kind, time_of_day: null };
    case RoutineTimeKind.EXACT:
      return { day_period: null, time_kind: time.kind, time_of_day: toTimeColumn(time.time) };
    case RoutineTimeKind.PERIOD:
      return { day_period: time.period, time_kind: time.kind, time_of_day: null };
  }
}
export function toArchivedView(row: ArchivedTaskRow): ArchivedTaskView {
  return {
    archivedAt: row.archived_at,
    endDate: row.end_date ? fromDay(row.end_date) : null,
    frequency: toFrequency(row),
    id: row.id,
    name: row.name,
    scheduleChangedOn: row.schedule_changed_on ? fromDay(row.schedule_changed_on) : null,
    startDate: fromDay(row.start_date),
    time: toTime(row),
  };
}
export function toFrequency(row: FrequencyColumns): TaskFrequency {
  if (row.frequency_kind === RoutineFrequencyKind.TIMES_PER_WEEK) {
    return {
      kind: RoutineFrequencyKind.TIMES_PER_WEEK,
      timesPerWeek: row.times_per_week as number,
    };
  }

  if (row.frequency_kind === RoutineFrequencyKind.ONCE) {
    return { kind: RoutineFrequencyKind.ONCE };
  }

  const interval = row.frequency_interval as number;

  if (row.frequency_unit === RecurrenceUnit.WEEK) {
    return {
      interval,
      kind: RoutineFrequencyKind.INTERVAL,
      unit: RecurrenceUnit.WEEK,
      weekdays: row.weekdays === null ? [] : maskToWeekdays(row.weekdays),
    };
  }

  return {
    interval,
    kind: RoutineFrequencyKind.INTERVAL,
    unit: row.frequency_unit as Exclude<RecurrenceUnit, RecurrenceUnit.WEEK>,
  };
}
// Spec 186: a link row (Decimal quantity to number with 3 decimals).
export function toStockLink(row: {
  item_id: string;
  position: number;
  quantity: Prisma.Decimal;
  unit: string;
}): RoutineTaskStockLink {
  return {
    itemId: row.item_id,
    position: row.position,
    quantity: Number(row.quantity.toFixed(3)),
    unit: row.unit as RoutineLinkUnit,
  };
}
export function toTaskEntity(row: RoutineTaskRow): RoutineTaskEntity {
  return {
    archivedAt: row.archived_at,
    assigneeIds: row.assignees.map((assignee) => assignee.user_id).sort(),
    assignmentMode: row.assignment_mode as RoutineAssignmentMode,
    createdAt: row.created_at,
    creatorId: row.creator_id,
    endDate: row.end_date ? fromDay(row.end_date) : null,
    frequency: toFrequency(row),
    goal: toGoal(row),
    id: row.id,
    lastDoneBefore: row.last_done_before ? fromDay(row.last_done_before) : null,
    maintenance: row.maintenance,
    name: row.name,
    notes: row.notes,
    roomId: row.room_id,
    rotation: toRotation(row),
    routineId: row.routine_id,
    scheduleChangedOn: row.schedule_changed_on ? fromDay(row.schedule_changed_on) : null,
    scheduleMode: row.schedule_mode as RoutineScheduleMode,
    startDate: fromDay(row.start_date),
    stockLinks: row.stock_items.map(toStockLink),
    stockMode: row.stock_mode as RoutineStockMode,
    time: toTime(row),
    updatedAt: row.updated_at,
    weight: row.weight,
  };
}
export function toTimeColumn(time: string): Date {
  return new Date(`1970-01-01T${time}:00.000Z`);
}
// Members come ordered by position; a gap in the positions keeps the order.
export function toTime(
  row: Pick<RoutineTaskRow, 'day_period' | 'time_kind' | 'time_of_day'>,
): TaskTimeOfDay {
  if (row.time_kind === RoutineTimeKind.EXACT) {
    return {
      kind: RoutineTimeKind.EXACT,
      time: fromTimeColumn(row.time_of_day as Date),
    };
  }

  if (row.time_kind === RoutineTimeKind.PERIOD) {
    return { kind: RoutineTimeKind.PERIOD, period: row.day_period as RoutineDayPeriod };
  }

  return { kind: RoutineTimeKind.ANY };
}

function toRotation(row: RoutineTaskRow): null | RoutineRotation {
  if (row.rotation === null) {
    return null;
  }

  return {
    anchorDate: fromDay(row.rotation.anchor_date),
    anchorPosition: row.rotation.anchor_position,
    memberIds: [...row.rotation.members]
      .sort((a, b) => a.position - b.position)
      .map((member) => member.user_id),
    unit: row.rotation.unit as RoutineRotationUnit,
  };
}
