import { Prisma } from '@db/client';
import {
  GoalDayRow,
  GoalEntryRow,
} from '@routine/data/repository/datasource/IRoutineGoalDatasource';
import {
  RoutineGoalDay,
  RoutineGoalEntry,
  RoutineTaskGoal,
} from '@routine/domain/entity/RoutineGoalEntity';
import { RoutineGoalUnit } from '@routine/domain/enum';

type GoalColumns = {
  goal_amount: null | Prisma.Decimal;
  goal_step: null | Prisma.Decimal;
  goal_unit: null | string;
  goal_unit_label: null | string;
};

function fromDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}
// numeric(12,2) -> integer hundredths (no float drift in the sums).
export function fromDecimal(value: number | Prisma.Decimal | string): number {
  return Math.round(new Prisma.Decimal(value).mul(100).toNumber());
}
export function goalColumns(goal: null | RoutineTaskGoal): {
  goal_amount: null | string;
  goal_step: null | string;
  goal_unit: null | RoutineGoalUnit;
  goal_unit_label: null | string;
} {
  return goal === null
    ? { goal_amount: null, goal_step: null, goal_unit: null, goal_unit_label: null }
    : {
        goal_amount: toDecimal(goal.amountCents),
        goal_step: toDecimal(goal.stepCents),
        goal_unit: goal.unit,
        goal_unit_label: goal.unitLabel,
      };
}
export function toDecimal(cents: number): string {
  return (cents / 100).toFixed(2);
}
export function toGoal(row: GoalColumns): null | RoutineTaskGoal {
  if (!row.goal_amount || !row.goal_unit || !row.goal_step) {
    return null;
  }

  return {
    amountCents: fromDecimal(row.goal_amount),
    stepCents: fromDecimal(row.goal_step),
    unit: row.goal_unit as RoutineGoalUnit,
    unitLabel: row.goal_unit_label,
  };
}
export function toGoalDay(row: GoalDayRow): RoutineGoalDay {
  return {
    dueDate: fromDay(row.due_date),
    entryCount: row.entry_count,
    goalCents: fromDecimal(row.goal_amount),
    lastLoggedAt: row.last_logged_at,
    taskId: row.task_id,
    totalCents: fromDecimal(row.total),
    unit: row.goal_unit as RoutineGoalUnit,
    unitLabel: row.goal_unit_label,
  };
}
export function toGoalEntry(row: GoalEntryRow): RoutineGoalEntry {
  return {
    amountCents: fromDecimal(row.amount),
    clientId: row.client_id,
    dueDate: fromDay(row.due_date),
    id: row.id,
    loggedAt: row.logged_at,
    loggedById: row.logged_by_id,
    taskId: row.task_id,
  };
}
