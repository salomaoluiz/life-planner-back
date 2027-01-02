import { RoutineGoalUnit } from '@routine/domain/enum';

// Spec 191: amounts are integer hundredths ("cents") inside the back; the API layer converts with `GoalAmount.toNumber`.
export interface RoutineGoalDay {
  dueDate: string;
  entryCount: number;
  goalCents: number;
  lastLoggedAt: Date | null;
  taskId: string;
  totalCents: number;
  unit: RoutineGoalUnit;
  unitLabel: null | string;
}
export interface RoutineGoalEntry {
  amountCents: number;
  clientId: null | string;
  dueDate: string;
  id: string;
  loggedAt: Date;
  loggedById: null | string;
  taskId: string;
}
// The goal of a task (or of a template task): `stepCents` is the "+step" of the quick button.
export interface RoutineTaskGoal {
  amountCents: number;
  stepCents: number;
  unit: RoutineGoalUnit;
  unitLabel: null | string;
}

export function goalDayKey(taskId: string, dueDate: string): string {
  return `${taskId}|${dueDate}`;
}
export function sameGoal(left: null | RoutineTaskGoal, right: null | RoutineTaskGoal): boolean {
  if (left === null || right === null) {
    return left === right;
  }

  return (
    left.amountCents === right.amountCents &&
    left.stepCents === right.stepCents &&
    left.unit === right.unit &&
    left.unitLabel === right.unitLabel
  );
}
